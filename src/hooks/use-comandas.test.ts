import { describe, expect, it } from "vitest";
import { chavesInvalidacaoComanda } from "./use-comandas";

describe("invalidação de comandas", () => {
  it("consumo inclui comanda, estoque, produtos, vendas e financeiro", () => {
    expect(chavesInvalidacaoComanda(7, "consumo")).toEqual([
      ["comandas"], ["comandas", 7], ["estoque", "saldos"], ["estoque", "movimentos"], ["produtos"], ["vendas"], ["financeiro", "resumo"],
    ]);
  });

  it("recebimento inclui comanda, caixa e financeiro sem catálogo", () => {
    expect(chavesInvalidacaoComanda(7, "financeiro")).toEqual([
      ["comandas"], ["comandas", 7], ["caixa", "atual"], ["financeiro", "resumo"],
    ]);
  });
});
