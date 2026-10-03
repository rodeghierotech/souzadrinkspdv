import { describe, expect, it } from "vitest";
import { MOBILE_MORE_DESTINATIONS, MOBILE_PDV_DESTINATIONS } from "./pdv-navigation";

describe("navegação móvel do PDV", () => {
  it("preserva os quatro destinos principais e expõe estoque, caixa e financeiro em Mais", () => {
    expect(MOBILE_PDV_DESTINATIONS.map((item) => item.href)).toEqual(["/pdv", "/pdv/rapido", "/historico", "/produtos"]);
    expect(MOBILE_MORE_DESTINATIONS.map((item) => item.href)).toEqual(["/estoque", "/caixa", "/financeiro"]);
  });
});
