import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createPostgresTestDb } from "../../test/create-postgres-test-db";
import { fichaTecnicaItem, produto } from "../../db/schema.postgres";
import { salvarFichaTecnica } from "./technical-sheet-service";

test("ficha valida ingrediente dentro da mesma transação e rollback preserva estado", async () => {
  const f = await createPostgresTestDb();
  try {
    const [drink] = await f.db.insert(produto).values({ nome: "Drink", preco: 20, tipoEstoque: "preparado" }).returning();
    const [vodka] = await f.db.insert(produto).values({ nome: "Vodka", preco: 80, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000 }).returning();
    await assert.rejects(() => f.db.transaction(async (tx) => {
      await tx.update(produto).set({ tipoEstoque: "unidade" }).where(eq(produto.id, vodka.id));
      await salvarFichaTecnica(drink.id, [{ ingredienteId: vodka.id, quantidadeMl: 50 }], tx);
    }), /unidade|quantidade/i);
    assert.equal((await f.db.select().from(produto).where(eq(produto.id, vodka.id)))[0].tipoEstoque, "liquido");
    assert.equal((await f.db.select().from(fichaTecnicaItem)).length, 0);
  } finally { await f.close(); }
});

test("substituição da ficha remove os itens anteriores apenas após validar os novos", async () => {
  const f = await createPostgresTestDb();
  try {
    const [drink] = await f.db.insert(produto).values({ nome: "Drink", preco: 20, tipoEstoque: "preparado" }).returning();
    const [vodka] = await f.db.insert(produto).values({ nome: "Vodka", preco: 80, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000 }).returning();
    const [gelo] = await f.db.insert(produto).values({ nome: "Gelo", preco: 2, tipoEstoque: "unidade" }).returning();
    await f.db.transaction(async (tx) => salvarFichaTecnica(drink.id, [{ ingredienteId: vodka.id, quantidadeMl: 50 }], tx));
    await assert.rejects(() => f.db.transaction(async (tx) => salvarFichaTecnica(drink.id, [{ ingredienteId: gelo.id, quantidadeMl: 50 }], tx)), /unidade|quantidade/i);
    const itens = await f.db.select().from(fichaTecnicaItem);
    assert.equal(itens.length, 1);
    assert.equal(itens[0].ingredienteId, vodka.id);
  } finally { await f.close(); }
});
