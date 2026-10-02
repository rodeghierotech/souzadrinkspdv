import assert from "node:assert/strict";
import test from "node:test";
import { concluirTentativaItemComanda, ErroItemComandaApi, limparTentativasItemComanda, prepararTentativaItemComanda, type TentativasItemComanda } from "./command-item-request";

test("retry, timeout e confirmação mantêm chave; mudança semântica troca e sucesso pode limpar", () => {
  const base = { comandaId: 1, produtoId: 2, quantidade: 1 };
  const tentativas: TentativasItemComanda = new Map();
  const primeira = prepararTentativaItemComanda(base, tentativas, () => "a", 1);
  assert.equal(prepararTentativaItemComanda({ ...base, confirmacoes: [{ tipo: "estoque_negativo", produtoId: 2, tipoSaldo: "unidades_fechadas", deficitBase: 1 }] }, tentativas, () => "b", 2).idempotencyKey, "a");
  assert.equal(prepararTentativaItemComanda({ ...base, quantidade: 2 }, tentativas, () => "b", 3).idempotencyKey, "b");
  concluirTentativaItemComanda(tentativas, primeira);
  assert.equal(prepararTentativaItemComanda(base, tentativas, () => "c", 4).idempotencyKey, "c");
});

test("tentativas A e B concorrentes são independentes e sucesso limpa somente sua assinatura", () => {
  const tentativas: TentativasItemComanda = new Map();
  const a = prepararTentativaItemComanda({ comandaId: 1, produtoId: 1, quantidade: 1 }, tentativas, () => "a", 1);
  const b = prepararTentativaItemComanda({ comandaId: 1, produtoId: 2, quantidade: 1 }, tentativas, () => "b", 2);
  concluirTentativaItemComanda(tentativas, b);
  assert.equal(prepararTentativaItemComanda({ comandaId: 1, produtoId: 1, quantidade: 1 }, tentativas, () => "outra", 3).idempotencyKey, "a");
  assert.equal(tentativas.has(b.assinatura), false);
  limparTentativasItemComanda(tentativas, 31 * 60_000, 30 * 60_000);
  assert.equal(tentativas.size, 0);
});

test("erro estruturado preserva código, confirmações e chave do 409", () => {
  const confirmacoes = [{ tipo: "estoque_negativo" as const, produtoId: 2, tipoSaldo: "unidades_fechadas" as const, deficitBase: 1 }];
  const erro = new ErroItemComandaApi({ error: "Confirme", code: "ESTOQUE_NEGATIVO_CONFIRMAR", confirmacoes, idempotencyKey: "tentativa" }, 409);
  assert.equal(erro.code, "ESTOQUE_NEGATIVO_CONFIRMAR"); assert.deepEqual(erro.confirmacoes, confirmacoes); assert.equal(erro.idempotencyKey, "tentativa"); assert.equal(erro.status, 409);
});
