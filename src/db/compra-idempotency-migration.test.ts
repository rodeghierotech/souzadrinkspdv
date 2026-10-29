import assert from "node:assert/strict";
import test from "node:test";
import { createPostgresTestDb } from "../test/create-postgres-test-db";
import { compraEstoque } from "./schema.postgres";

test("baseline PostgreSQL preserva metadados opcionais e protege nova chave de compra", async () => {
  const f = await createPostgresTestDb();
  try {
    const [legada] = await f.db.insert(compraEstoque).values({ data: "2026-10-01", custoTotalCentavos: 100 }).returning();
    assert.equal(legada.idempotencyKey, null);
    assert.equal(legada.requestFingerprint, null);
    await f.db.insert(compraEstoque).values({ data: "2026-10-02", custoTotalCentavos: 200, idempotencyKey: "compra-nova", requestFingerprint: "fingerprint" });
    await assert.rejects(
      () => f.db.insert(compraEstoque).values({ data: "2026-10-03", custoTotalCentavos: 300, idempotencyKey: "compra-nova", requestFingerprint: "outro" }),
      (error: unknown) => (error as { cause?: { code?: string } }).cause?.code === "23505",
    );
  } finally { await f.close(); }
});
