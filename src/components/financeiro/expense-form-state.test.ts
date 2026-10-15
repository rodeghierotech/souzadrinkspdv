import assert from "node:assert/strict";
import test from "node:test";
import { adquirirTravaEnvioDespesa, liberarTravaEnvioDespesa, valoresIniciaisDespesa } from "./expense-form-state";

test("edição inicia com os valores existentes sem alterar os valores do cadastro", () => {
  const despesa = {
    id: 7,
    descricao: "Conta de luz",
    categoria: "Operacional",
    valorCentavos: 12345,
    data: "2026-10-02",
    createdAt: "2026-10-02T12:00:00.000Z",
  };

  assert.deepEqual(valoresIniciaisDespesa(despesa, "2026-10-04"), {
    descricao: "Conta de luz",
    categoria: "Operacional",
    valor: "123,45",
    data: "2026-10-02",
  });
  assert.deepEqual(valoresIniciaisDespesa(null, "2026-10-04"), {
    descricao: "",
    categoria: "",
    valor: "",
    data: "2026-10-04",
  });
});

test("trava de envio bloqueia submissão duplicada e pode ser liberada", () => {
  const trava = { current: false };

  assert.equal(adquirirTravaEnvioDespesa(trava), true);
  assert.equal(adquirirTravaEnvioDespesa(trava), false);
  liberarTravaEnvioDespesa(trava);
  assert.equal(adquirirTravaEnvioDespesa(trava), true);
});
