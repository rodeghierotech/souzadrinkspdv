import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createTestDb } from "../../test/create-test-db";
import { fichaTecnicaItem, produto } from "../../db/schema";
import { salvarFichaTecnica } from "./technical-sheet-service";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import * as schema from "../../db/schema";

test("ficha valida ingrediente dentro da mesma transação e rollback preserva estado", () => {
  const f = createTestDb();
  try {
    const [drink] = f.db.insert(produto).values({ nome: "Drink", preco: 20, tipoEstoque: "preparado" }).returning().all();
    const [vodka] = f.db.insert(produto).values({ nome: "Vodka", preco: 80, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000 }).returning().all();
    assert.throws(() => f.db.transaction((tx) => {
      tx.update(produto).set({ tipoEstoque: "unidade" }).where(eq(produto.id, vodka.id)).run();
      salvarFichaTecnica(drink.id, [{ ingredienteId: vodka.id, quantidadeMl: 50 }], tx);
    }), /líquido/i);
    assert.equal(f.db.select().from(produto).where(eq(produto.id, vodka.id)).all()[0].tipoEstoque, "liquido");
    assert.equal(f.db.select().from(fichaTecnicaItem).all().length, 0);
  } finally { f.close(); }
});

test("duas conexões: escrita concorrente falha com SQLITE_BUSY e retry revalida tipo", () => {
  const diretorio = mkdtempSync(join(tmpdir(), "santa-adega-ficha-"));
  const arquivo = join(diretorio, "estoque.sqlite");
  let sqliteA: Database.Database | undefined;
  let sqliteB: Database.Database | undefined;
  let transacaoA = false;
  try {
    sqliteA = new Database(arquivo);
    sqliteA.pragma("foreign_keys = ON");
    sqliteA.pragma("journal_mode = WAL");
    const dbA = drizzle({ client: sqliteA, schema });
    migrate(dbA, { migrationsFolder: join(process.cwd(), "src", "db", "migrations") });
    sqliteB = new Database(arquivo);
    sqliteB.pragma("foreign_keys = ON");
    sqliteB.pragma("busy_timeout = 0");
    const dbB = drizzle({ client: sqliteB, schema });
    const [drink] = dbA.insert(produto).values({ nome: "Drink concorrente", preco: 20, tipoEstoque: "preparado" }).returning().all();
    const [vodka] = dbA.insert(produto).values({ nome: "Vodka concorrente", preco: 80, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000 }).returning().all();

    sqliteA.exec("BEGIN IMMEDIATE");
    transacaoA = true;
    sqliteA.prepare("UPDATE produto SET tipo_estoque = 'unidade' WHERE id = ?").run(vodka.id);
    assert.throws(() => dbB.transaction((tx) => salvarFichaTecnica(drink.id, [{ ingredienteId: vodka.id, quantidadeMl: 50 }], tx)), (error: unknown) => {
      const e = error as { code?: string; cause?: { code?: string }; message?: string };
      return String(e.code ?? e.cause?.code ?? e.message).includes("SQLITE_BUSY") || /database is locked/i.test(String(e.message));
    });
    sqliteA.exec("COMMIT");
    transacaoA = false;
    assert.throws(() => dbB.transaction((tx) => salvarFichaTecnica(drink.id, [{ ingredienteId: vodka.id, quantidadeMl: 50 }], tx)), /líquido/i);
    assert.equal(dbB.select().from(fichaTecnicaItem).all().length, 0);
  } finally {
    if (transacaoA) sqliteA?.exec("ROLLBACK");
    sqliteB?.close();
    sqliteA?.close();
    const alvo = resolve(diretorio);
    const base = resolve(tmpdir());
    if (!alvo.startsWith(base + sep)) throw new Error("Diretório temporário fora da área segura.");
    rmSync(alvo, { recursive: true, force: true });
  }
});
