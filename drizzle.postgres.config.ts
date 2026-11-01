import { defineConfig } from "drizzle-kit";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd(), false);

const databaseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;

if (!databaseUrl) throw new Error("DATABASE_URL ou TEST_DATABASE_URL é obrigatória para gerar migrations PostgreSQL.");

export default defineConfig({
  schema: "./src/db/schema.postgres.ts",
  out: "./src/db/migrations-postgres",
  dialect: "postgresql",
  dbCredentials: { url: databaseUrl },
  verbose: true,
  strict: true,
});
