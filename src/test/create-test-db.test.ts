import assert from "node:assert/strict";
import test from "node:test";
import { createTestDb } from "./create-test-db";

test("cria fixture de teste PostgreSQL sem expor conexão SQLite", async () => {
  const fixture = await createTestDb();

  try {
    assert.equal("sqlite" in fixture, false);
  } finally {
    await fixture.close();
  }
});
