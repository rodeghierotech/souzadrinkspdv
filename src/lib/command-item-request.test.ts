import assert from "node:assert/strict";
import test from "node:test";
import { concluirTentativaItemComanda, ErroItemComandaApi, prepararTentativaItemComanda } from "./command-item-request";

test("retry, timeout e confirmação mantêm chave; mudança semântica troca e sucesso pode limpar", () => {
  const base = { comandaId: 1, produtoId: 2, quantidade: 1 };
  const primeira = prepararTentativaItemComanda(base, null, () => "a");
  assert.equal(prepararTentativaItemComanda({ ...base, confirmacoes: [{ tipo: "estoque_negativo", produtoId: 2, tipoSaldo: "unidades_fechadas", deficitBase: 1 }] }, primeira, () => "b").idempotencyKey, "a");
  assert.equal(prepararTentativaItemComanda({ ...base, quantidade: 2 }, primeira, () => "b").idempotencyKey, "b");
  assert.equal(concluirTentativaItemComanda(primeira, "a"), null);
  assert.equal(prepararTentativaItemComanda(base, concluirTentativaItemComanda(primeira, "a"), () => "c").idempotencyKey, "c");
});

test("erro estruturado preserva código, confirmações e chave do 409", () => {
  const confirmacoes = [{ tipo: "estoque_negativo" as const, produtoId: 2, tipoSaldo: "unidades_fechadas" as const, deficitBase: 1 }];
  const erro = new ErroItemComandaApi({ error: "Confirme", code: "ESTOQUE_NEGATIVO_CONFIRMAR", confirmacoes, idempotencyKey: "tentativa" }, 409);
  assert.equal(erro.code, "ESTOQUE_NEGATIVO_CONFIRMAR"); assert.deepEqual(erro.confirmacoes, confirmacoes); assert.equal(erro.idempotencyKey, "tentativa"); assert.equal(erro.status, 409);
});
