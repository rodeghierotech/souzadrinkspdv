import assert from "node:assert/strict";
import test from "node:test";
import { podeEditarFicha, estadoFicha } from "./technical-sheet-state";

test("ficha bloqueia edição e salvamento antes do carregamento ou após falha", () => {
  assert.equal(podeEditarFicha(estadoFicha("loading")), false);
  assert.equal(podeEditarFicha(estadoFicha("error")), false);
  assert.equal(podeEditarFicha(estadoFicha("ready")), true);
});
