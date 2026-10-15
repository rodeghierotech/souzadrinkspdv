import assert from "node:assert/strict";
import test from "node:test";
import { obterStatusEstoque, estoqueMinimoSchema } from "./stock-status";

test("unidades no mínimo precisam reposição; zero e negativo ficam sem estoque", () => {
  const produto = { tipoEstoque: "unidade" as const, estoqueMinimo: 5, conteudoEmbalagemMl: null };
  assert.equal(obterStatusEstoque(produto, { unidadesFechadas: 6, volumeAbertoMl: 0 }), "normal");
  assert.equal(obterStatusEstoque(produto, { unidadesFechadas: 5, volumeAbertoMl: 0 }), "baixo");
  assert.equal(obterStatusEstoque(produto, { unidadesFechadas: 0, volumeAbertoMl: 0 }), "sem_estoque");
  assert.equal(obterStatusEstoque(produto, { unidadesFechadas: -1, volumeAbertoMl: 0 }), "sem_estoque");
});

test("líquido considera ml de embalagens fechadas e do volume aberto", () => {
  const produto = { tipoEstoque: "liquido" as const, estoqueMinimo: 1200, conteudoEmbalagemMl: 1000 };
  assert.equal(obterStatusEstoque(produto, { unidadesFechadas: 1, volumeAbertoMl: 200 }), "baixo");
  assert.equal(obterStatusEstoque(produto, { unidadesFechadas: 1, volumeAbertoMl: 201 }), "normal");
  assert.equal(obterStatusEstoque(produto, { unidadesFechadas: 0, volumeAbertoMl: 50 }), "baixo");
  assert.equal(obterStatusEstoque(produto, { unidadesFechadas: 0, volumeAbertoMl: 0 }), "sem_estoque");
});

test("mínimo zero não marca saldo positivo baixo; preparados não têm saldo direto", () => {
  assert.equal(obterStatusEstoque({ tipoEstoque: "unidade", estoqueMinimo: 0, conteudoEmbalagemMl: null }, { unidadesFechadas: 1, volumeAbertoMl: 0 }), "normal");
  for (const tipoEstoque of ["sem_controle", "preparado"] as const) {
    assert.equal(obterStatusEstoque({ tipoEstoque, estoqueMinimo: 5, conteudoEmbalagemMl: null }, { unidadesFechadas: 0, volumeAbertoMl: 0 }), null);
  }
});

test("mínimo recusa negativos, fracionários e números fora do limite seguro", () => {
  for (const valor of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, Infinity]) assert.equal(estoqueMinimoSchema.safeParse(valor).success, false);
  assert.equal(estoqueMinimoSchema.parse(0), 0);
  assert.equal(estoqueMinimoSchema.parse(3000), 3000);
});
