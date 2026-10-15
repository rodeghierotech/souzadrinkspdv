import assert from "node:assert/strict";
import test from "node:test";
import { rotuloApresentacaoComanda } from "./comanda-review-utils";

test("mostra a apresentação selecionada no item da comanda", () => {
  assert.equal(rotuloApresentacaoComanda({ apresentacaoId: 8, produto: { apresentacoes: [{ id: 8, nome: "Dose" }] } }), "Dose");
});

test("usa preço padrão quando o item não possui apresentação", () => {
  assert.equal(rotuloApresentacaoComanda({ apresentacaoId: null, produto: { apresentacoes: [{ id: 8, nome: "Dose" }] } }), "Preço padrão");
});
