import { obterDbPostgres } from "./postgres";

/** Banco operacional PostgreSQL. O arquivo SQLite legado não é usado em runtime. */
export const db = obterDbPostgres();
export type DB = typeof db;
