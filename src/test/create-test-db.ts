import { createPostgresTestDb } from "./create-postgres-test-db";

/**
 * Fixture compartilhado pelos testes de integração.
 *
 * Cada chamada exige TEST_DATABASE_URL, serializa o acesso e limpa somente a
 * base de testes antes do cenário. Não há fallback para SQLite nem DATABASE_URL.
 */
export async function createTestDb() {
  return createPostgresTestDb();
}
