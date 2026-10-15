import assert from "node:assert/strict";
import test from "node:test";
import { obterUrlBancoProducao, obterUrlBancoTeste, opcoesClientePostgres } from "./connection-options";
import { obterDbPostgres } from "./postgres";

test("recusa iniciar a conexão de produção sem DATABASE_URL", () => {
  assert.throws(() => obterUrlBancoProducao({}), /DATABASE_URL/i);
});

test("recusa executar testes na mesma URL da produção", () => {
  assert.throws(
    () => obterUrlBancoTeste({ DATABASE_URL: "postgresql://producao", TEST_DATABASE_URL: "postgresql://producao" }),
    /teste.*produção|produção.*teste/i,
  );
});

test("recusa executar testes sem TEST_DATABASE_URL", () => {
  assert.throws(() => obterUrlBancoTeste({ DATABASE_URL: "postgresql://producao" }), /TEST_DATABASE_URL/i);
});

test("configura o pooler transacional sem prepared statements", () => {
  const opcoes = opcoesClientePostgres("postgresql://postgres:senha@aws-0-sa-east-1.pooler.supabase.com:6543/postgres");

  assert.equal(opcoes.prepare, false);
  assert.equal(opcoes.ssl, "require");
});

test("cria o cliente PostgreSQL sob demanda sem realizar consulta", () => {
  const banco = obterDbPostgres({ DATABASE_URL: "postgresql://postgres:senha@aws-0-sa-east-1.pooler.supabase.com:6543/postgres" });

  assert.equal(typeof banco.transaction, "function");
});
