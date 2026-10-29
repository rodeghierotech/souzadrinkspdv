import assert from "node:assert/strict";
import test from "node:test";
import { createPostgresTestDb } from "../test/create-postgres-test-db";
import { caixaSessao, consumo } from "./schema.postgres";

test("baseline PostgreSQL aceita snapshots nulos e protege a chave de consumo", async () => {
  const f = await createPostgresTestDb();
  try {
    const [caixa] = await f.db.insert(caixaSessao).values({ dataOperacional: "2026-10-02", fundoInicialCentavos: 0 }).returning();
    const [legado] = await f.db.insert(consumo).values({ caixaId: caixa.id, idempotencyKey: "antigo", requestFingerprint: "hash", totalBrutoCentavos: 6000, totalFinalCentavos: 6000 }).returning();
    assert.equal(legado.resultadoFinalSnapshotJson, null);
    await f.db.insert(consumo).values({ caixaId: caixa.id, idempotencyKey: "novo", requestFingerprint: "outro", totalBrutoCentavos: 1200, totalFinalCentavos: 1200 });
    await assert.rejects(
      () => f.db.insert(consumo).values({ caixaId: caixa.id, idempotencyKey: "novo", requestFingerprint: "diferente", totalBrutoCentavos: 1200, totalFinalCentavos: 1200 }),
      (error: unknown) => (error as { cause?: { code?: string } }).cause?.code === "23505",
    );
  } finally { await f.close(); }
});
