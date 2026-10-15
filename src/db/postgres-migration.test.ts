import assert from "node:assert/strict";
import test from "node:test";
import { loadEnvConfig } from "@next/env";
import postgres from "postgres";
import { obterUrlBancoTeste } from "./connection-options";

Object.assign(process.env, { NODE_ENV: "test" });
loadEnvConfig(process.cwd(), false);

const colunasObrigatorias = [
  "produto.custo_centavos",
  "produto.estoque_minimo",
  "ficha_tecnica_item.quantidade_ml",
  "ficha_tecnica_item.quantidade_unidades",
  "consumo.idempotency_key",
  "recebimento_parcela.tipo_cartao",
  "user.id",
  "session.token",
];

test("baseline PostgreSQL cria as tabelas e colunas operacionais", async () => {
  const sql = postgres(obterUrlBancoTeste(process.env), { prepare: false, ssl: "require" });
  try {
    const colunas = await sql<{ tabela: string; coluna: string }[]>`
      select table_name as tabela, column_name as coluna
      from information_schema.columns
      where table_schema = 'public'
    `;
    const encontradas = new Set(colunas.map((item) => `${item.tabela}.${item.coluna}`));

    assert.deepEqual(
      colunasObrigatorias.filter((coluna) => !encontradas.has(coluna)),
      [],
      "a baseline deve criar as colunas obrigatórias",
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
});
