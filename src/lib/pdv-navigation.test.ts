import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MOBILE_MORE_DESTINATIONS, MOBILE_PDV_DESTINATIONS } from "./pdv-navigation";

describe("navegação móvel do PDV", () => {
  it("preserva os quatro destinos principais e expõe caixa e financeiro em Mais", () => {
    assert.deepEqual(MOBILE_PDV_DESTINATIONS.map((item) => item.href), ["/pdv", "/pdv/rapido", "/dashboard", "/produtos"]);
    assert.deepEqual(MOBILE_MORE_DESTINATIONS.map((item) => item.href), ["/caixa", "/financeiro"]);
  });
});
