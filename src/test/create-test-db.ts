import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as schema from "../db/schema";

const migrationsFolder = join(process.cwd(), "src", "db", "migrations");

function applySqlMigration(sqlite: Database.Database, tag: string) {
  const sql = readFileSync(join(migrationsFolder, `${tag}.sql`), "utf8");
  for (const statement of sql.split("--> statement-breakpoint")) {
    if (statement.trim()) sqlite.exec(statement);
  }
}

export function createTestDb(options?: {
  beforeIntegratedMigration?: (sqlite: Database.Database) => void;
}) {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle({ client: sqlite, schema });

  if (options?.beforeIntegratedMigration) {
    for (const tag of ["0000_initial", "0001_venda_rapida", "0002_promocoes"]) {
      applySqlMigration(sqlite, tag);
    }
    options.beforeIntegratedMigration(sqlite);
    applySqlMigration(sqlite, "0003_pdv_integrado");
  } else {
    migrate(db, { migrationsFolder });
  }

  return { db, sqlite, close: () => sqlite.close() };
}
