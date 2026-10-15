import assert from "node:assert/strict";
import test from "node:test";
import { createPostgresTestDb } from "../../test/create-postgres-test-db";
import { fichaTecnicaItem, produto } from "../../db/schema.postgres";
import { validarMudancaTipoEstoque } from "./product-stock-integrity";

test("ingrediente usado em ficha não muda para modo incompatível", async () => {
  const f = await createPostgresTestDb();
  try {
    const [preparado] = await f.db.insert(produto).values({ nome: "Drink", preco: 20, tipoEstoque: "preparado" }).returning();
    const [ingrediente] = await f.db.insert(produto).values({ nome: "Vodka", preco: 80, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000 }).returning();
    await f.db.insert(fichaTecnicaItem).values({ produtoPreparadoId: preparado.id, ingredienteId: ingrediente.id, quantidadeMl: 50 });
    await assert.rejects(() => f.db.transaction(async (tx) => validarMudancaTipoEstoque(ingrediente.id, "unidade", tx)), /ingrediente|ficha/i);
    await assert.rejects(() => f.db.transaction(async (tx) => validarMudancaTipoEstoque(preparado.id, "sem_controle", tx)), /ficha/i);
    await assert.doesNotReject(() => f.db.transaction(async (tx) => validarMudancaTipoEstoque(ingrediente.id, "liquido", tx)));
  } finally { await f.close(); }
});
