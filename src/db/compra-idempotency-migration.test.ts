import assert from "node:assert/strict";
import test from "node:test";
import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import { join } from "node:path";

function aplicar(sqlite: Database.Database, tag: string) {
  const script = readFileSync(join(process.cwd(), "src", "db", "migrations", `${tag}.sql`), "utf8");
  for (const statement of script.split("--> statement-breakpoint")) if (statement.trim()) sqlite.exec(statement);
}

test("0003 antigo evolui para 0004 sem perder compra legada e protege novas chaves", () => {
  const sqlite = new Database(":memory:");
  try {
    sqlite.pragma("foreign_keys = ON");
    for (const tag of ["0000_initial", "0001_venda_rapida", "0002_promocoes", "0003_pdv_integrado"]) aplicar(sqlite, tag);
    sqlite.prepare("INSERT INTO compra_estoque (data, custo_total_centavos) VALUES (?, ?)").run("2026-10-01", 100);
    aplicar(sqlite, "0004_compra_idempotency");
    const legada = sqlite.prepare("SELECT idempotency_key AS chave, request_fingerprint AS fingerprint FROM compra_estoque WHERE id = 1").get() as { chave: string | null; fingerprint: string | null };
    assert.deepEqual(legada, { chave: null, fingerprint: null });
    sqlite.prepare("INSERT INTO compra_estoque (data, custo_total_centavos, idempotency_key, request_fingerprint) VALUES (?, ?, ?, ?)").run("2026-10-02", 200, "compra-nova", "fingerprint");
    assert.throws(() => sqlite.prepare("INSERT INTO compra_estoque (data, custo_total_centavos, idempotency_key, request_fingerprint) VALUES (?, ?, ?, ?)").run("2026-10-03", 300, "compra-nova", "outro"), /unique|constraint/i);
  } finally { sqlite.close(); }
});
