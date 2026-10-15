import test from "node:test";
import assert from "node:assert/strict";
import { produtoUnicoParaBusca } from "./quick-sale-catalog-state";

const produtos = [
  { id: 1, nome: "Cerveja Premium 600ml", codigoBarras: "7890000000028" },
  { id: 2, nome: "Cerveja Pilsen 600ml", codigoBarras: null },
];

test("seleciona a única correspondência visível ao confirmar a busca", () => {
  assert.equal(produtoUnicoParaBusca([produtos[0]], "Cerveja Premium"), produtos[0]);
});

test("prioriza correspondência exata de código de barras", () => {
  assert.equal(produtoUnicoParaBusca(produtos, "7890000000028"), produtos[0]);
});

test("não seleciona produto quando a busca não é inequívoca", () => {
  assert.equal(produtoUnicoParaBusca(produtos, "Cerveja"), null);
});
