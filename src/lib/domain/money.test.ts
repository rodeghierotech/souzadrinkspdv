import assert from "node:assert/strict";
import test from "node:test";
import { dividirIgualmente, validarRateio } from "./money";

test("divide centavos igualmente e entrega o resto à última parte", () => {
  assert.deepEqual(dividirIgualmente(1000, 3), [333, 333, 334]);
});

test("exige uma quantidade positiva de partes", () => {
  assert.throws(() => dividirIgualmente(1000, 0), /partes/i);
  assert.throws(() => dividirIgualmente(1000, -1), /partes/i);
});

test("rejeita total insuficiente para dar ao menos um centavo a cada parte", () => {
  assert.throws(() => dividirIgualmente(1, 2), /centavo/i);
  assert.throws(() => dividirIgualmente(0, 1), /positivo/i);
});

test("rejeita rateio com parcela zerada ou negativa", () => {
  assert.throws(() => validarRateio(1000, [1000, 0]), /positiv/i);
  assert.throws(() => validarRateio(1000, [1001, -1]), /positiv/i);
});

test("informa o total esperado em reais quando o rateio diverge", () => {
  assert.throws(() => validarRateio(1000, [500, 499]), /R\$ 10,00/);
});
