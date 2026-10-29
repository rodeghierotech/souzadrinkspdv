import assert from "node:assert/strict";
import test from "node:test";
import { converterApresentacao, planejarConsumoEstoque } from "./inventory";

test("converte caixas e doses para a unidade base da apresentação", () => {
  const caixaDe12 = { unidade: "caixa" as const, tipoSaldo: "unidades_fechadas" as const, fatorBase: 12 };
  const doseDe50Ml = { unidade: "dose" as const, tipoSaldo: "volume_aberto_ml" as const, fatorBase: 50 };
  const litro = { unidade: "litro" as const, tipoSaldo: "volume_aberto_ml" as const, fatorBase: 1000 };
  const fatorMaximo = { unidade: "caixa" as const, tipoSaldo: "unidades_fechadas" as const, fatorBase: Number.MAX_SAFE_INTEGER };

  assert.equal(converterApresentacao(caixaDe12, 1), 12);
  assert.equal(converterApresentacao(doseDe50Ml, 2), 100);
  assert.equal(converterApresentacao(litro, 1), 1000);
  assert.throws(() => converterApresentacao(fatorMaximo, 2), /inteiro seguro/i);
});

test("converte litro para mililitros do saldo de volume aberto", () => {
  const litro = { unidade: "litro" as const, tipoSaldo: "volume_aberto_ml" as const, fatorBase: 1000 };

  assert.equal(converterApresentacao(litro, 2), 2000);
  assert.throws(
    () => converterApresentacao({ ...litro, tipoSaldo: "unidades_fechadas" as const }, 1),
    /não corresponde ao tipo de saldo/i,
  );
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

test("aceita saldos negativos seguros como entrada de uma operação seguinte", () => {
  const planoUnidades = planejarConsumoEstoque({
    produtoId: 14,
    modo: "unidades",
    unidadesFechadas: -1,
    consumoUnidades: 1,
    permitirNegativo: false,
    tipoMovimentoConsumo: "venda",
  });
  const planoVolume = planejarConsumoEstoque({
    produtoId: 15,
    modo: "volume",
    unidadesFechadas: -2,
    volumeAbertoMl: -30,
    consumoMl: 10,
    embalagemMl: 100,
    confirmarAbertura: true,
    permitirNegativo: false,
    tipoMovimentoConsumo: "venda",
  });

  assert.deepEqual(planoUnidades.saldoFinal, { unidadesFechadas: -2, volumeAbertoMl: 0 });
  assert.deepEqual(planoVolume.saldoFinal, { unidadesFechadas: -2, volumeAbertoMl: -40 });
  assert.deepEqual(planoVolume.confirmacoes, [
    { tipo: "estoque_negativo", produtoId: 15, tipoSaldo: "volume_aberto_ml", deficitBase: 40 },
  ]);
});

test("calcula mais de uma embalagem e retorna confirmações simultâneas", () => {
  const plano = planejarConsumoEstoque({
    produtoId: 16,
    modo: "volume",
    unidadesFechadas: 2,
    volumeAbertoMl: 10,
    consumoMl: 211,
    embalagemMl: 100,
    confirmarAbertura: false,
    permitirNegativo: false,
    tipoMovimentoConsumo: "venda",
  });

  assert.deepEqual(plano.confirmacoes, [
    { tipo: "abrir_embalagem", produtoId: 16, quantidadeEmbalagens: 2 },
    { tipo: "estoque_negativo", produtoId: 16, tipoSaldo: "volume_aberto_ml", deficitBase: 1 },
  ]);
  assert.deepEqual(plano.movimentos, [
    { produtoId: 16, tipoSaldo: "unidades_fechadas", quantidadeBase: -2, tipoMovimento: "abertura_embalagem" },
    { produtoId: 16, tipoSaldo: "volume_aberto_ml", quantidadeBase: 200, tipoMovimento: "abertura_embalagem" },
    { produtoId: 16, tipoSaldo: "volume_aberto_ml", quantidadeBase: -211, tipoMovimento: "venda" },
  ]);
  assert.deepEqual(plano.saldoFinal, { unidadesFechadas: 0, volumeAbertoMl: -1 });
  assert.equal(plano.saldoFinal.unidadesFechadas, 2 - 2);
  assert.equal(plano.saldoFinal.volumeAbertoMl, 10 + 200 - 211);
});

test("rejeita saldo de entrada fora do limite de inteiro seguro", () => {
  assert.throws(() => planejarConsumoEstoque({
    produtoId: 17,
    modo: "unidades",
    unidadesFechadas: Number.MAX_SAFE_INTEGER + 1,
    consumoUnidades: 1,
    permitirNegativo: false,
    tipoMovimentoConsumo: "venda",
  }), /inteiro seguro/i);
});

test("preserva operações cujo resultado fica exatamente dentro do limite seguro", () => {
  const plano = planejarConsumoEstoque({
    produtoId: 21,
    modo: "unidades",
    unidadesFechadas: Number.MAX_SAFE_INTEGER,
    consumoUnidades: 1,
    permitirNegativo: false,
    tipoMovimentoConsumo: "venda",
  });

  assert.deepEqual(plano.saldoFinal, { unidadesFechadas: Number.MAX_SAFE_INTEGER - 1, volumeAbertoMl: 0 });
});

test("rejeita soma ou multiplicação de abertura que ultrapassa inteiro seguro", () => {
  assert.throws(() => planejarConsumoEstoque({
    produtoId: 18,
    modo: "volume",
    unidadesFechadas: 1,
    volumeAbertoMl: Number.MAX_SAFE_INTEGER - 1,
    consumoMl: Number.MAX_SAFE_INTEGER,
    embalagemMl: Number.MAX_SAFE_INTEGER,
    confirmarAbertura: true,
    permitirNegativo: true,
    tipoMovimentoConsumo: "venda",
  }), /inteiro seguro/i);
  assert.throws(() => planejarConsumoEstoque({
    produtoId: 19,
    modo: "volume",
    unidadesFechadas: 2,
    volumeAbertoMl: 0,
    consumoMl: Number.MAX_SAFE_INTEGER,
    embalagemMl: Math.floor(Number.MAX_SAFE_INTEGER / 2) + 1,
    confirmarAbertura: true,
    permitirNegativo: true,
    tipoMovimentoConsumo: "venda",
  }), /inteiro seguro/i);
});

test("rejeita saldo final de unidades fora do limite inteiro seguro", () => {
  assert.throws(() => planejarConsumoEstoque({
    produtoId: 20,
    modo: "unidades",
    unidadesFechadas: Number.MIN_SAFE_INTEGER,
    consumoUnidades: Number.MAX_SAFE_INTEGER,
    permitirNegativo: true,
    tipoMovimentoConsumo: "venda",
  }), /inteiro seguro/i);
});
