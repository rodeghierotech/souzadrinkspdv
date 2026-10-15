import assert from "node:assert/strict";
import test from "node:test";
import { ordenarLinhasCatalogoEstoque, projetarCatalogoEstoque } from "./product-stock-overview";

const produto = (id: number, tipoEstoque: "unidade" | "liquido" | "preparado" = "unidade") => ({
  id,
  nome: `Produto ${id}`,
  preco: 10,
  custoCentavos: null,
  codigoBarras: null,
  categoria: "outro" as const,
  marca: null,
  tipoEstoque,
  conteudoEmbalagemMl: tipoEstoque === "liquido" ? 1000 : null,
  volumeDoseMl: null,
  estoqueMinimo: 3,
  ativo: true,
  createdAt: null,
  updatedAt: null,
});

test("combina catálogo e saldo sem excluir produtos não controlados", () => {
  const resultado = projetarCatalogoEstoque(
    [produto(1), produto(2, "liquido"), produto(3, "preparado")],
    [
      { ...produto(1), unidadesFechadas: 5, volumeAbertoMl: 0, statusEstoque: "normal" as const },
      { ...produto(2, "liquido"), unidadesFechadas: 0, volumeAbertoMl: 0, statusEstoque: "sem_estoque" as const },
    ],
  );

  assert.equal(resultado.linhas.length, 3);
  assert.deepEqual(resultado.indicadores, {
    produtos: 3,
    controlados: 2,
    normais: 1,
    baixos: 0,
    semEstoque: 1,
  });
  assert.equal(resultado.linhas[2].saldo, null);
});

test("saldo líquido exibe total disponível incluindo volume aberto", () => {
  const resultado = projetarCatalogoEstoque([produto(2, "liquido")], [
    { ...produto(2, "liquido"), unidadesFechadas: 2, volumeAbertoMl: 250, statusEstoque: "normal" as const },
  ]);

  assert.equal(resultado.linhas[0].saldo?.totalDisponivel, 2250);
});

test("prioriza sem estoque e estoque baixo sem alterar a ordem dentro de cada situação", () => {
  const resultado = projetarCatalogoEstoque(
    [produto(1), produto(2), produto(3), produto(4, "preparado")],
    [
      { ...produto(1), unidadesFechadas: 8, volumeAbertoMl: 0, statusEstoque: "normal" as const },
      { ...produto(2), unidadesFechadas: 3, volumeAbertoMl: 0, statusEstoque: "baixo" as const },
      { ...produto(3), unidadesFechadas: 0, volumeAbertoMl: 0, statusEstoque: "sem_estoque" as const },
    ],
  );

  assert.deepEqual(ordenarLinhasCatalogoEstoque(resultado.linhas).map((linha) => linha.id), [3, 2, 1, 4]);
});
