import assert from "node:assert/strict";
import test from "node:test";
import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import { join } from "node:path";

function aplicar(sqlite: Database.Database, tag: string) {
  const script = readFileSync(join(process.cwd(), "src", "db", "migrations", `${tag}.sql`), "utf8");
  for (const statement of script.split("--> statement-breakpoint")) if (statement.trim()) sqlite.exec(statement);
}

test("0005 preserva consumo e apresentação antigos com campos nullable e chave única", () => {
  const sqlite = new Database(":memory:");
  try {
    sqlite.pragma("foreign_keys = ON");
    for (const tag of ["0000_initial", "0001_venda_rapida", "0002_promocoes", "0003_pdv_integrado", "0004_compra_idempotency"]) aplicar(sqlite, tag);
    sqlite.exec("INSERT INTO produto (id, nome, preco) VALUES (1, 'Garrafa', 60);");
    sqlite.exec("INSERT INTO produto_apresentacao (id, produto_id, nome, unidade, tipo_saldo, fator_base) VALUES (1, 1, 'Dose', 'dose', 'volume_aberto_ml', 50);");
    sqlite.exec("INSERT INTO caixa_sessao (id, data_operacional, fundo_inicial_centavos) VALUES (1, '2026-10-02', 0);");
    sqlite.exec("INSERT INTO consumo (id, caixa_id, idempotency_key, total_bruto_centavos, total_final_centavos) VALUES (1, 1, 'antigo', 6000, 6000);");
    aplicar(sqlite, "0005_consumo_fingerprint_apresentacao_preco");
    assert.deepEqual(sqlite.prepare("SELECT idempotency_key, request_fingerprint, total_final_centavos FROM consumo WHERE id = 1").get(), { idempotency_key: "antigo", request_fingerprint: null, total_final_centavos: 6000 });
    assert.deepEqual(sqlite.prepare("SELECT nome, fator_base, preco_centavos FROM produto_apresentacao WHERE id = 1").get(), { nome: "Dose", fator_base: 50, preco_centavos: null });
    sqlite.exec("UPDATE produto_apresentacao SET preco_centavos = 1200 WHERE id = 1;");
    sqlite.exec("INSERT INTO consumo (caixa_id, idempotency_key, request_fingerprint, total_bruto_centavos, total_final_centavos) VALUES (1, 'novo', 'hash', 1200, 1200);");
    assert.throws(() => sqlite.exec("INSERT INTO consumo (caixa_id, idempotency_key, request_fingerprint, total_bruto_centavos, total_final_centavos) VALUES (1, 'novo', 'outro', 1200, 1200);"), /unique|constraint/i);
  } finally { sqlite.close(); }
});

test("0006 preserva consumos antigos com snapshot final nullable", () => {
  const sqlite = new Database(":memory:");
  try {
    sqlite.pragma("foreign_keys = ON");
    for (const tag of ["0000_initial", "0001_venda_rapida", "0002_promocoes", "0003_pdv_integrado", "0004_compra_idempotency", "0005_consumo_fingerprint_apresentacao_preco"]) aplicar(sqlite, tag);
    sqlite.exec("INSERT INTO caixa_sessao (id, data_operacional, fundo_inicial_centavos) VALUES (1, '2026-10-02', 0);");
    sqlite.exec("INSERT INTO consumo (id, caixa_id, idempotency_key, request_fingerprint, total_bruto_centavos, total_final_centavos) VALUES (1, 1, 'legado', 'hash', 1000, 1000);");
    aplicar(sqlite, "0006_consumo_resultado_snapshot");
    assert.deepEqual(sqlite.prepare("SELECT idempotency_key, resultado_final_snapshot_json FROM consumo WHERE id = 1").get(), { idempotency_key: "legado", resultado_final_snapshot_json: null });
  } finally { sqlite.close(); }
});
