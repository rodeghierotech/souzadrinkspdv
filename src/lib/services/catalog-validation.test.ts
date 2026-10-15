import test from "node:test";
import assert from "node:assert/strict";
import { validarFichaTecnica } from "./catalog-validation";

test("aceita receita com bebida em ml e gelo por unidade", () => {
  assert.doesNotThrow(() => validarFichaTecnica(1, [
    { ingredienteId: 2, quantidadeMl: 100 },
    { ingredienteId: 3, quantidadeUnidades: 1 },
  ], new Map([[1, "preparado"], [2, "liquido"], [3, "unidade"]])));
});

test("recusa unidade de medida incompatível com o ingrediente", () => {
  assert.throws(() => validarFichaTecnica(1, [{ ingredienteId: 3, quantidadeMl: 100 }], new Map([[1, "preparado"], [3, "unidade"]])));
});
