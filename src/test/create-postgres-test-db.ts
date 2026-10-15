import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { obterUrlBancoTeste, opcoesClientePostgres } from "../db/connection-options";
import * as schema from "../db/schema.postgres";

const TEST_LOCK = 74_943_251;

let environmentLoaded = false;

function obterUrlTeste() {
  if (!environmentLoaded) {
    Object.assign(process.env, { NODE_ENV: "test" });
    loadEnvConfig(process.cwd(), false);
    environmentLoaded = true;
  }
  return obterUrlBancoTeste(process.env);
}

/**
 * Serializa os testes que compartilham o banco PostgreSQL isolado e o limpa
 * antes de cada fixture. O advisory lock pertence à conexão da fixture.
 */
export async function createPostgresTestDb() {
  const url = obterUrlTeste();
  const lockClient = postgres(url, { ...opcoesClientePostgres(url), max: 1 });
  const lockConnection = await lockClient.reserve();
  const client = postgres(url, { ...opcoesClientePostgres(url), max: 1 });
  let locked = false;

  try {
    await lockConnection`select pg_advisory_lock(${TEST_LOCK})`;
    locked = true;
    const tables = await client.unsafe("select tablename from pg_tables where schemaname = 'public' and tablename <> '__drizzle_migrations'") as { tablename: string }[];
    const identifiers = tables.map(({ tablename }) => `"${tablename.replaceAll('"', '""')}"`);
    if (identifiers.length) await client.unsafe(`truncate table ${identifiers.join(", ")} restart identity cascade`);

    return {
      db: drizzle({ client, schema }),
      async close() {
        if (locked) {
          locked = false;
          await lockConnection`select pg_advisory_unlock(${TEST_LOCK})`;
        }
        lockConnection.release();
        await client.end({ timeout: 0 });
        await lockClient.end({ timeout: 0 });
      },
    };
  } catch (error) {
    if (locked) await lockConnection`select pg_advisory_unlock(${TEST_LOCK})`;
    lockConnection.release();
    await client.end({ timeout: 0 });
    await lockClient.end({ timeout: 0 });
    throw error;
  }
}
