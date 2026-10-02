import assert from "node:assert/strict";
import test from "node:test";
import { concluirTentativaItemComanda, ErroItemComandaApi, limparTentativasItemComanda, prepararTentativaItemComanda, urlRemocaoConsumoComanda, type TentativasItemComanda } from "./command-item-request";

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

test("mais de cinquenta tentativas recentes não expulsam a primeira nem trocam sua chave", () => {
  const tentativas: TentativasItemComanda = new Map();
  const primeira = prepararTentativaItemComanda({ comandaId: 1, produtoId: 1, quantidade: 1 }, tentativas, () => "primeira", 1);
  for (let produtoId = 2; produtoId <= 75; produtoId++) prepararTentativaItemComanda({ comandaId: 1, produtoId, quantidade: 1 }, tentativas, () => `chave-${produtoId}`, produtoId);
  assert.equal(tentativas.size, 75);
  assert.equal(prepararTentativaItemComanda({ comandaId: 1, produtoId: 1, quantidade: 1 }, tentativas, () => "nova", 100).idempotencyKey, primeira.idempotencyKey);
});

test("TTL remove somente tentativa expirada", () => {
  const tentativas: TentativasItemComanda = new Map();
  prepararTentativaItemComanda({ comandaId: 1, produtoId: 1, quantidade: 1 }, tentativas, () => "antiga", 1);
  const recente = prepararTentativaItemComanda({ comandaId: 1, produtoId: 2, quantidade: 1 }, tentativas, () => "recente", 20 * 60_000);
  limparTentativasItemComanda(tentativas, 31 * 60_000, 30 * 60_000);
  assert.equal(tentativas.size, 1); assert.equal([...tentativas.values()][0].idempotencyKey, recente.idempotencyKey);
});

test("cliente de remoção sempre explicita contrato integral", () => {
  assert.equal(urlRemocaoConsumoComanda(7, 9), "/api/comandas/7/items?lancamentoId=9&removeAll=true");
  assert.throws(() => urlRemocaoConsumoComanda(0, 9));
});

test("erro estruturado preserva código, confirmações e chave do 409", () => {
  const confirmacoes = [{ tipo: "estoque_negativo" as const, produtoId: 2, tipoSaldo: "unidades_fechadas" as const, deficitBase: 1 }];
  const erro = new ErroItemComandaApi({ error: "Confirme", code: "ESTOQUE_NEGATIVO_CONFIRMAR", confirmacoes, idempotencyKey: "tentativa" }, 409);
  assert.equal(erro.code, "ESTOQUE_NEGATIVO_CONFIRMAR"); assert.deepEqual(erro.confirmacoes, confirmacoes); assert.equal(erro.idempotencyKey, "tentativa"); assert.equal(erro.status, 409);
});
