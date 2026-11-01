import assert from "node:assert/strict";
import test from "node:test";
import { filtrarComandasAbertas, limiteConsultaComandas } from "./comandas-list-state";

const comandas = [
  { identificador: "João", cliente: { nome: "João da Silva", telefone: "11999990000" } },
  { identificador: "Mesa 8", cliente: { nome: "Maria", telefone: "21988887777" } },
];

test("busca comandas abertas por nome, telefone ou identificador", () => {
  assert.deepEqual(filtrarComandasAbertas(comandas, "maria"), [comandas[1]]);
  assert.deepEqual(filtrarComandasAbertas(comandas, "9999"), [comandas[0]]);
  assert.deepEqual(filtrarComandasAbertas(comandas, "mesa"), [comandas[1]]);
});

test("consulta aberta tem limite seguro, sem mudar limites de outros status", () => {
  assert.equal(limiteConsultaComandas("aberta", null), 100);
  assert.equal(limiteConsultaComandas("aberta", "50"), 50);
  assert.equal(limiteConsultaComandas("todos", "50"), 50);
  assert.equal(limiteConsultaComandas("fechada", null), 100);
});
