import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createTestDb } from "../../test/create-test-db";
import { caixaSessao, cliente, comanda, comandaLancamento, compraEstoque, despesa, recebimento, recebimentoParcela } from "../../db/schema";
import { abrirCaixa, exigirCaixaAberto, fecharCaixa, obterCaixaAtual } from "./cash-register-service";
import { atualizarDespesa, criarDespesa, excluirDespesa, listarDespesas, obterResumoMensal } from "./finance-service";

const dia = new Date("2026-10-02T15:00:00.000Z");
const diaSeguinte = new Date("2026-10-03T15:00:00.000Z");
let proximoRecebimento = 0;

function registrarRecebimento(f: ReturnType<typeof createTestDb>, caixaId: number, data: Date, parcelas: { formaPagamento: "dinheiro" | "pix" | "cartao"; valorCentavos: number }[], status: "confirmado" | "estornado" = "confirmado", informativo?: { recebido: number; troco: number }) {
  const totalCentavos = parcelas.reduce((sum, parcela) => sum + parcela.valorCentavos, 0);
  const [registro] = f.db.insert(recebimento).values({ caixaId, idempotencyKey: `r-${++proximoRecebimento}`, totalCentavos, status, createdAt: data, valorRecebidoDinheiroCentavos: informativo?.recebido, trocoCentavos: informativo?.troco }).returning().all();
  for (const parcela of parcelas) f.db.insert(recebimentoParcela).values({ recebimentoId: registro.id, ...parcela }).run();
}

test("impede segundo caixa na mesma data, inclusive após fechamento", () => {
  const f = createTestDb();
  try {
    const aberto = abrirCaixa(1000, f.db, dia);
    fecharCaixa(aberto.id, 1000, undefined, f.db, dia);
    assert.throws(() => abrirCaixa(0, f.db, dia), /já existe/i);
    assert.equal(f.db.select().from(caixaSessao).all().length, 1);
  } finally { f.close(); }
});

test("caixa anterior aberto bloqueia nova abertura e transação de venda no dia seguinte", () => {
  const f = createTestDb();
  try {
    abrirCaixa(1000, f.db, dia);
    assert.throws(() => abrirCaixa(0, f.db, diaSeguinte), /feche o caixa anterior/i);
    assert.throws(() => f.db.transaction((tx) => exigirCaixaAberto(tx, diaSeguinte)), /feche o caixa anterior/i);
    assert.equal(f.db.select().from(caixaSessao).all().length, 1);
  } finally { f.close(); }
});

test("gate aceita transação síncrona atual e recusa dia fechado", () => {
  const f = createTestDb();
  try {
    const aberto = abrirCaixa(0, f.db, dia);
    assert.equal(f.db.transaction((tx) => exigirCaixaAberto(tx, dia).id), aberto.id);
    fecharCaixa(aberto.id, 0, undefined, f.db, dia);
    assert.throws(() => f.db.transaction((tx) => exigirCaixaAberto(tx, dia)), /caixa fechado/i);
  } finally { f.close(); }
});

test("fechamento fotografa parcelas confirmadas; dinheiro recebido e troco são informativos", () => {
  const f = createTestDb();
  try {
    const aberto = abrirCaixa(1000, f.db, dia);
    registrarRecebimento(f, aberto.id, dia, [{ formaPagamento: "dinheiro", valorCentavos: 800 }, { formaPagamento: "pix", valorCentavos: 300 }], "confirmado", { recebido: 1000, troco: 200 });
    registrarRecebimento(f, aberto.id, dia, [{ formaPagamento: "cartao", valorCentavos: 500 }]);
    registrarRecebimento(f, aberto.id, dia, [{ formaPagamento: "dinheiro", valorCentavos: 900 }], "estornado");
    const fechamento = fecharCaixa(aberto.id, 1700, "Conferido", f.db, dia);
    assert.equal(fechamento.totalDinheiroCentavos, 800);
    assert.equal(fechamento.totalPixCentavos, 300);
    assert.equal(fechamento.totalCartaoCentavos, 500);
    assert.equal(fechamento.valorEsperadoDinheiroCentavos, 1800);
    assert.equal(fechamento.diferencaCentavos, -100);
    assert.equal(fechamento.observacaoFechamento, "Conferido");
    assert.equal(obterCaixaAtual(f.db, dia)?.sessao.status, "fechado");
  } finally { f.close(); }
});

test("despesa e compra afetam resultado mensal, sem alterar caixa físico; pendência é separada", () => {
  const f = createTestDb();
  try {
    const aberto = abrirCaixa(2000, f.db, dia);
    registrarRecebimento(f, aberto.id, dia, [{ formaPagamento: "dinheiro", valorCentavos: 1500 }, { formaPagamento: "pix", valorCentavos: 500 }]);
    f.db.insert(despesa).values({ descricao: "Energia", categoria: "Operação", valorCentavos: 300, data: "2026-10-02" }).run();
    f.db.insert(compraEstoque).values({ data: "2026-10-02", custoTotalCentavos: 700 }).run();
    f.db.insert(despesa).values({ descricao: "Outro mês", categoria: "Operação", valorCentavos: 900, data: "2026-09-30" }).run();
    const [pessoa] = f.db.insert(cliente).values({ nome: "Ana" }).returning().all();
    const [conta] = f.db.insert(comanda).values({ identificador: "Mesa 1", clienteId: pessoa.id }).returning().all();
    f.db.insert(comandaLancamento).values({ comandaId: conta.id, tipo: "debito", valorCentavos: 1200, descricao: "Consumo", origemTipo: "teste" }).run();
    const resumo = obterResumoMensal("2026-10", f.db);
    assert.equal(resumo.totalRecebidoCentavos, 2000);
    assert.equal(resumo.despesasCentavos, 300);
    assert.equal(resumo.comprasCentavos, 700);
    assert.equal(resumo.resultadoCentavos, 1000);
    assert.equal(resumo.pendenteComandasCentavos, 1200);
    const fechado = fecharCaixa(aberto.id, 3500, undefined, f.db, dia);
    assert.equal(fechado.valorEsperadoDinheiroCentavos, 3500);
    assert.equal(f.db.select().from(caixaSessao).where(eq(caixaSessao.id, aberto.id)).get()?.diferencaCentavos, 0);
  } finally { f.close(); }
});

test("despesas realizadas podem ser criadas, editadas e excluídas com valores seguros", () => {
  const f = createTestDb();
  try {
    assert.throws(() => criarDespesa({ descricao: "Inválida", categoria: "Geral", valorCentavos: Number.MAX_SAFE_INTEGER + 1, data: "2026-10-02" }, f.db), /centavos/i);
    const criada = criarDespesa({ descricao: "  Energia  ", categoria: "  Operação  ", valorCentavos: 300, data: "2026-10-02" }, f.db);
    assert.equal(listarDespesas("2026-10", f.db)[0].descricao, "Energia");
    const atualizada = atualizarDespesa(criada.id, { descricao: "Água", categoria: "Operação", valorCentavos: 450, data: "2026-10-03" }, f.db);
    assert.equal(atualizada.valorCentavos, 450);
    assert.equal(obterResumoMensal("2026-10", f.db).despesasCentavos, 450);
    excluirDespesa(criada.id, f.db);
    assert.equal(obterResumoMensal("2026-10", f.db).despesasCentavos, 0);
  } finally { f.close(); }
});

test("aba antiga do caixa A não fecha caixa B após a virada do dia", () => {
  const f = createTestDb();
  try {
    const caixaA = abrirCaixa(1000, f.db, dia);
    fecharCaixa(caixaA.id, 1000, undefined, f.db, dia);
    const caixaB = abrirCaixa(2000, f.db, diaSeguinte);
    assert.throws(() => fecharCaixa(caixaA.id, 1000, undefined, f.db, diaSeguinte), /caixa.*aberto|conflito/i);
    assert.equal(f.db.select().from(caixaSessao).where(eq(caixaSessao.id, caixaB.id)).get()?.status, "aberto");
  } finally { f.close(); }
});

test("replay do fechamento não altera outra sessão aberta", () => {
  const f = createTestDb();
  try {
    const caixaA = abrirCaixa(0, f.db, dia);
    fecharCaixa(caixaA.id, 0, undefined, f.db, dia);
    const caixaB = abrirCaixa(500, f.db, diaSeguinte);
    assert.throws(() => fecharCaixa(caixaA.id, 0, undefined, f.db, diaSeguinte), /caixa.*aberto|conflito/i);
    const sessaoB = f.db.select().from(caixaSessao).where(eq(caixaSessao.id, caixaB.id)).get();
    assert.equal(sessaoB?.status, "aberto");
    assert.equal(sessaoB?.valorContadoCentavos, null);
  } finally { f.close(); }
});

test("ano e mês rejeitam limites fora do contrato e preservam a fronteira exclusiva de dezembro", () => {
  const f = createTestDb();
  try {
    assert.throws(() => obterResumoMensal("0009-01", f.db), /mês inválido/i);
    assert.throws(() => obterResumoMensal("9999-12", f.db), /mês inválido/i);
    assert.throws(() => listarDespesas("9999-01", f.db), /mês inválido/i);
    f.db.insert(despesa).values({ descricao: "Dezembro", categoria: "Geral", valorCentavos: 100, data: "9998-12-31" }).run();
    f.db.insert(despesa).values({ descricao: "Janeiro", categoria: "Geral", valorCentavos: 200, data: "9999-01-01" }).run();
    assert.equal(obterResumoMensal("9998-12", f.db).despesasCentavos, 100);
  } finally { f.close(); }
});
