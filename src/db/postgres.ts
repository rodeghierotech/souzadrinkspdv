import { drizzle } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import { obterUrlBancoProducao, opcoesClientePostgres } from "./connection-options";
import * as schema from "./schema.postgres";

type VariaveisBanco = Readonly<Record<string, string | undefined>>;

let cliente: Sql | undefined;

export function obterClientePostgres(variaveis: VariaveisBanco = process.env) {
  if (!cliente) {
    const url = obterUrlBancoProducao(variaveis);
    cliente = postgres(url, opcoesClientePostgres(url));
  }
  return cliente;
}

export function obterDbPostgres(variaveis: VariaveisBanco = process.env) {
  return drizzle({ client: obterClientePostgres(variaveis), schema });
}

export type PostgresDb = ReturnType<typeof obterDbPostgres>;
export type PostgresTransaction = Parameters<Parameters<PostgresDb["transaction"]>[0]>[0];
