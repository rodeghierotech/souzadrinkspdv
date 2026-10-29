import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createPostgresTestDb } from "../test/create-postgres-test-db";
import { movimentoEstoque, produto, produtoApresentacao } from "./schema.postgres";

test("baseline PostgreSQL inicia estoque mínimo sem alterar apresentações e movimentos", async () => {
  const f = await createPostgresTestDb();
  try {
    const [cerveja] = await f.db.insert(produto).values({ nome: "Cerveja", preco: 8, tipoEstoque: "unidade" }).returning();
    const [apresentacao] = await f.db.insert(produtoApresentacao).values({ produtoId: cerveja.id, nome: "Caixa 12", unidade: "caixa", tipoSaldo: "unidades_fechadas", fatorBase: 12 }).returning();
    const [movimento] = await f.db.insert(movimentoEstoque).values({ produtoId: cerveja.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 24, tipoMovimento: "saldo_inicial" }).returning();
    assert.equal(cerveja.estoqueMinimo, 0);
    await f.db.update(produto).set({ estoqueMinimo: 5 }).where(eq(produto.id, cerveja.id));
    assert.equal((await f.db.select().from(produto).where(eq(produto.id, cerveja.id)))[0].estoqueMinimo, 5);
    assert.equal((await f.db.select().from(produtoApresentacao))[0].id, apresentacao.id);
    assert.equal((await f.db.select().from(movimentoEstoque))[0].id, movimento.id);
    await assert.rejects(
      () => f.db.update(produto).set({ estoqueMinimo: -1 }).where(eq(produto.id, cerveja.id)),
      (error: unknown) => (error as { cause?: { code?: string } }).cause?.code === "23514",
    );
  } finally { await f.close(); }
});
