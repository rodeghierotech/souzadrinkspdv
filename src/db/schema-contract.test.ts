import assert from "node:assert/strict";
import test from "node:test";
import { produto, produtoApresentacao } from "./schema.postgres";
import { createTestDb } from "../test/create-test-db";

test("fixture PostgreSQL inicia o catálogo operacional vazio", async () => {
  const fixture = await createTestDb();

  try {
    assert.deepEqual(await fixture.db.select().from(produto), []);
    assert.deepEqual(await fixture.db.select().from(produtoApresentacao), []);
  } finally {
    await fixture.close();
  }
});

test("baseline PostgreSQL mantém a referência entre apresentação e produto", async () => {
  const fixture = await createTestDb();

  try {
    await assert.rejects(
      fixture.db.insert(produtoApresentacao).values({
        produtoId: 999_999,
        nome: "Unidade",
        unidade: "unidade",
        tipoSaldo: "unidades_fechadas",
        fatorBase: 1,
      }),
    );
  } finally {
    await fixture.close();
  }
});
