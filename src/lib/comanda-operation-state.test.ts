import assert from "node:assert/strict";
import test from "node:test";
import {
  estadoInicialOperacaoComanda,
  podeOperarComanda,
  reduzirOperacaoComanda,
} from "./comanda-operation-state";

test("entra na seleção ao abrir uma comanda e preserva o id ao revisar", () => {
    const selecionando = reduzirOperacaoComanda(estadoInicialOperacaoComanda, {
      tipo: "abrir_produtos",
      comandaId: 42,
    });

    assert.deepEqual(selecionando, { comandaId: 42, etapa: "produtos" });
    assert.deepEqual(reduzirOperacaoComanda(selecionando, { tipo: "revisar" }), {
      comandaId: 42,
      etapa: "revisao",
    });
});

test("volta da revisão para produtos sem descartar a comanda", () => {
    const revisao = { comandaId: 42, etapa: "revisao" } as const;

    assert.deepEqual(reduzirOperacaoComanda(revisao, { tipo: "voltar_produtos" }), {
      comandaId: 42,
      etapa: "produtos",
    });
});

test("só retorna ao gerenciamento quando essa ação é escolhida", () => {
    const produtos = { comandaId: 42, etapa: "produtos" } as const;

    assert.deepEqual(reduzirOperacaoComanda(produtos, { tipo: "voltar_gerenciamento" }),
      estadoInicialOperacaoComanda,
    );
});

test("impede operação quando a comanda foi encerrada externamente", () => {
  assert.equal(podeOperarComanda("aberta"), true);
  assert.equal(podeOperarComanda("fechada"), false);
  assert.equal(podeOperarComanda("cancelada"), false);
});
