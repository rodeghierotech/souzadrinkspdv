import assert from "node:assert/strict";
import test from "node:test";
import { converterApresentacao, planejarConsumoEstoque } from "./inventory";

test("converte caixas e doses para a unidade base da apresentação", () => {
  const caixaDe12 = { unidade: "caixa" as const, tipoSaldo: "unidades_fechadas" as const, fatorBase: 12 };
  const doseDe50Ml = { unidade: "dose" as const, tipoSaldo: "volume_aberto_ml" as const, fatorBase: 50 };
  const litro = { unidade: "litro" as const, tipoSaldo: "volume_aberto_ml" as const, fatorBase: 1000 };

  assert.equal(converterApresentacao(caixaDe12, 1), 12);
  assert.equal(converterApresentacao(doseDe50Ml, 2), 100);
  assert.equal(converterApresentacao(litro, 1), 1000);
});

test("planeja abrir embalagem quando o volume aberto não cobre o consumo", () => {
  const plano = planejarConsumoEstoque({
    produtoId: 42,
    modo: "volume",
    unidadesFechadas: 5,
    volumeAbertoMl: 20,
    consumoMl: 50,
    embalagemMl: 1000,
    confirmarAbertura: false,
    permitirNegativo: false,
    tipoMovimentoConsumo: "venda",
  });

  assert.deepEqual(plano.confirmacoes, [
    { tipo: "abrir_embalagem", produtoId: 42, quantidadeEmbalagens: 1 },
  ]);
  assert.deepEqual(plano.movimentos, [
    { produtoId: 42, tipoSaldo: "unidades_fechadas", quantidadeBase: -1, tipoMovimento: "abertura_embalagem" },
    { produtoId: 42, tipoSaldo: "volume_aberto_ml", quantidadeBase: 1000, tipoMovimento: "abertura_embalagem" },
    { produtoId: 42, tipoSaldo: "volume_aberto_ml", quantidadeBase: -50, tipoMovimento: "venda" },
  ]);
  assert.deepEqual(plano.saldoFinal, { unidadesFechadas: 4, volumeAbertoMl: 970 });
});

test("consome primeiro o volume aberto sem abrir embalagem", () => {
  const plano = planejarConsumoEstoque({
    produtoId: 7,
    modo: "volume",
    unidadesFechadas: 2,
    volumeAbertoMl: 70,
    consumoMl: 50,
    embalagemMl: 1000,
    confirmarAbertura: true,
    permitirNegativo: false,
    tipoMovimentoConsumo: "consumo_ficha",
  });

  assert.deepEqual(plano.movimentos, [
    { produtoId: 7, tipoSaldo: "volume_aberto_ml", quantidadeBase: -50, tipoMovimento: "consumo_ficha" },
  ]);
  assert.deepEqual(plano.confirmacoes, []);
  assert.deepEqual(plano.saldoFinal, { unidadesFechadas: 2, volumeAbertoMl: 20 });
});

test("planeja baixa de unidades e solicita confirmação para estoque negativo", () => {
  const plano = planejarConsumoEstoque({
    produtoId: 9,
    modo: "unidades",
    unidadesFechadas: 2,
    consumoUnidades: 3,
    permitirNegativo: false,
    tipoMovimentoConsumo: "venda",
  });

  assert.deepEqual(plano.confirmacoes, [
    { tipo: "estoque_negativo", produtoId: 9, tipoSaldo: "unidades_fechadas", deficitBase: 1 },
  ]);
  assert.deepEqual(plano.movimentos, [
    { produtoId: 9, tipoSaldo: "unidades_fechadas", quantidadeBase: -3, tipoMovimento: "venda" },
  ]);
  assert.deepEqual(plano.saldoFinal, { unidadesFechadas: -1, volumeAbertoMl: 0 });
});

test("confirma o déficit residual depois de abrir todas as embalagens disponíveis", () => {
  const plano = planejarConsumoEstoque({
    produtoId: 12,
    modo: "volume",
    unidadesFechadas: 1,
    volumeAbertoMl: 20,
    consumoMl: 250,
    embalagemMl: 100,
    confirmarAbertura: true,
    permitirNegativo: false,
    tipoMovimentoConsumo: "venda",
  });

  assert.deepEqual(plano.confirmacoes, [
    { tipo: "estoque_negativo", produtoId: 12, tipoSaldo: "volume_aberto_ml", deficitBase: 130 },
  ]);
  assert.deepEqual(plano.saldoFinal, { unidadesFechadas: 0, volumeAbertoMl: -130 });
});

test("não pede nova confirmação de estoque quando a negativa já foi permitida", () => {
  const plano = planejarConsumoEstoque({
    produtoId: 13,
    modo: "unidades",
    unidadesFechadas: 1,
    consumoUnidades: 2,
    permitirNegativo: true,
    tipoMovimentoConsumo: "consumo_ficha",
  });

  assert.deepEqual(plano.confirmacoes, []);
  assert.deepEqual(plano.saldoFinal, { unidadesFechadas: -1, volumeAbertoMl: 0 });
});
