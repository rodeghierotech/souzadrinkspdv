import test from "node:test";
import assert from "node:assert/strict";
import { adicionarParcelaComRestante, recalcularParcelaFinal, textoParcelaEmEdicao } from "./payment-parts-state";

test("preenche a última parcela com o restante após alterar a primeira", () => {
  const parcelas = recalcularParcelaFinal(2407, [
    { formaPagamento: "dinheiro", valorCentavos: 1000 },
    { formaPagamento: "pix", valorCentavos: 2407 },
  ], 0);
  assert.equal(parcelas[1].valorCentavos, 1407);
});

test("adiciona a segunda parcela já com o valor restante", () => {
  const parcelas = adicionarParcelaComRestante(2407, [{ formaPagamento: "dinheiro", valorCentavos: 1000 }]);
  assert.equal(parcelas[1].valorCentavos, 1407);
});

test("mantém o valor digitado da parcela enquanto ele ainda está sendo editado", () => {
  assert.equal(textoParcelaEmEdicao({ 1: "10" }, 1, 0), "10");
});
