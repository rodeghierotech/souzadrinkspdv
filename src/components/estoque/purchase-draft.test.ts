import assert from "node:assert/strict";
import test from "node:test";
import { prepararTentativaCompra, resultadoPertenceAoDraft } from "./purchase-draft";

test("retry idêntico mantém chave; payload editado recebe chave nova", () => {
  let sequencia = 0;
  const novaChave = () => `chave-${++sequencia}`;
  const inicial = prepararTentativaCompra({ data: "2026-10-02", custoTotalCentavos: 100, itens: [{ produtoId: 1, apresentacaoId: 2, quantidade: 3 }] }, null, novaChave);
  const retry = prepararTentativaCompra({ data: "2026-10-02", custoTotalCentavos: 100, itens: [{ produtoId: 1, apresentacaoId: 2, quantidade: 3 }] }, inicial, novaChave);
  const editada = prepararTentativaCompra({ data: "2026-10-02", custoTotalCentavos: 200, itens: [{ produtoId: 1, apresentacaoId: 2, quantidade: 3 }] }, retry, novaChave);
  assert.equal(retry.idempotencyKey, inicial.idempotencyKey);
  assert.notEqual(editada.idempotencyKey, inicial.idempotencyKey);
  assert.equal(sequencia, 2);
});

test("sucesso atrasado não pertence a rascunho alterado durante o envio", () => {
  const versaoEnviada = 4;
  assert.equal(resultadoPertenceAoDraft(versaoEnviada, 4), true);
  assert.equal(resultadoPertenceAoDraft(versaoEnviada, 5), false);
});
