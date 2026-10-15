import assert from "node:assert/strict";
import test from "node:test";
import { createPostgresTestDb } from "../../test/create-postgres-test-db";
import { fichaTecnicaItem, produto } from "../../db/schema.postgres";
import { calcularCustoReceita } from "./recipe-cost-service";

test("usa o custo de referência do ingrediente quando não há compra", async () => {
  const f = await createPostgresTestDb();
  try {
    const [copao] = await f.db.insert(produto).values({ nome: "Copão", preco: 25, tipoEstoque: "preparado" }).returning();
    const [whisky] = await f.db.insert(produto).values({ nome: "Whisky", preco: 100, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000, custoCentavos: 10_000 }).returning();
    const [gelo] = await f.db.insert(produto).values({ nome: "Gelo saborizado", preco: 2, tipoEstoque: "unidade", custoCentavos: 200 }).returning();
    await f.db.insert(fichaTecnicaItem).values([
      { produtoPreparadoId: copao.id, ingredienteId: whisky.id, quantidadeMl: 100 },
      { produtoPreparadoId: copao.id, ingredienteId: gelo.id, quantidadeUnidades: 1 },
    ]);
    assert.deepEqual(await calcularCustoReceita(copao.id, f.db), { custoEstimadoCentavos: 1_200, ingredientesSemCusto: [] });
  } finally { await f.close(); }
});
