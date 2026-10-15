import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chavesInvalidacaoComanda } from "./use-comandas";

describe("invalidação de comandas", () => {
  it("consumo inclui comanda, dashboard, estoque, produtos, vendas e financeiro", () => {
    assert.deepEqual(chavesInvalidacaoComanda(7, "consumo"), [
      ["comandas"], ["comandas", 7], ["dashboard"], ["estoque", "saldos"], ["estoque", "movimentos"], ["produtos"], ["vendas"], ["financeiro", "resumo"],
    ]);
  });

  it("recebimento inclui comanda, dashboard, caixa e financeiro sem catálogo", () => {
    assert.deepEqual(chavesInvalidacaoComanda(7, "financeiro"), [
      ["comandas"], ["comandas", 7], ["dashboard"], ["caixa", "atual"], ["financeiro", "resumo"],
    ]);
  });
});
