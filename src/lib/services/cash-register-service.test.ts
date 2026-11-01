import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createTestDb } from "../../test/create-test-db";
import { caixaSessao, cliente, comanda, comandaLancamento, compraEstoque, consumo, consumoItem, despesa, produto, rateio, recebimento, recebimentoParcela, sangriaCaixa } from "../../db/schema.postgres";
import { abrirCaixa, cancelarAberturaCaixa, cancelarFechamentoCaixa, exigirCaixaAberto, fecharCaixa, obterCaixaAtual, obterResumoOperacionalCaixa, registrarSangria } from "./cash-register-service";
import { atualizarDespesa, criarDespesa, excluirDespesa, listarDespesas, obterResumoMensal } from "./finance-service";

const dia = new Date("2026-10-02T15:00:00.000Z");
const diaSeguinte = new Date("2026-10-03T15:00:00.000Z");
let proximoRecebimento = 0;

type Fixture = Awaited<ReturnType<typeof createTestDb>>;

async function registrarRecebimento(f: Fixture, caixaId: number, data: Date, parcelas: { formaPagamento: "dinheiro" | "pix" | "cartao"; valorCentavos: number }[], status: "confirmado" | "estornado" = "confirmado", informativo?: { recebido: number; troco: number }) {
  const totalCentavos = parcelas.reduce((sum, parcela) => sum + parcela.valorCentavos, 0);
  const [registro] = await f.db.insert(recebimento).values({ caixaId, idempotencyKey: `r-${++proximoRecebimento}`, totalCentavos, status, createdAt: data, valorRecebidoDinheiroCentavos: informativo?.recebido, trocoCentavos: informativo?.troco }).returning();
  assert.ok(registro);
  for (const parcela of parcelas) await f.db.insert(recebimentoParcela).values({ recebimentoId: registro.id, ...parcela });
}

test("permite abrir outro caixa após fechar o anterior na mesma data", async () => {
  const f = await createTestDb();
  try {
    const aberto = await abrirCaixa(1000, f.db, dia);
    await fecharCaixa(aberto.id, f.db, dia);
    const reaberto = await abrirCaixa(0, f.db, dia);
    assert.notEqual(reaberto.id, aberto.id);
    assert.equal(reaberto.status, "aberto");
    assert.equal((await f.db.select().from(caixaSessao)).length, 2);
  } finally { await f.close(); }
});

test("cancelar abertura sem movimentos preserva o registro e permite nova abertura no dia", async () => {
  const f = await createTestDb();
  try {
    const aberto = await abrirCaixa(1000, f.db, dia);
    const cancelado = await cancelarAberturaCaixa(aberto.id, f.db, dia);
    assert.equal(cancelado.status, "cancelado");
    assert.equal(cancelado.canceladaAt?.toISOString(), dia.toISOString());
    const reaberto = await abrirCaixa(500, f.db, dia);
    assert.notEqual(reaberto.id, aberto.id);
    assert.equal((await f.db.select().from(caixaSessao)).length, 2);
  } finally { await f.close(); }
});

test("cancelamento de abertura recusa caixa que já possui movimentação", async () => {
  const f = await createTestDb();
  try {
    const aberto = await abrirCaixa(0, f.db, dia);
    await registrarRecebimento(f, aberto.id, dia, [{ formaPagamento: "pix", valorCentavos: 100 }]);
    await assert.rejects(cancelarAberturaCaixa(aberto.id, f.db, dia), /movimenta/i);
    assert.equal((await f.db.select().from(caixaSessao))[0]?.status, "aberto");
  } finally { await f.close(); }
});

test("cancelar fechamento reabre a sessão e recusa quando há caixa posterior aberto", async () => {
  const f = await createTestDb();
  try {
    const aberto = await abrirCaixa(0, f.db, dia);
    await fecharCaixa(aberto.id, f.db, dia);
    const reaberto = await cancelarFechamentoCaixa(aberto.id, f.db, dia);
    assert.equal(reaberto.status, "aberto");
    assert.equal(reaberto.fechamentoCanceladoAt?.toISOString(), dia.toISOString());
    await fecharCaixa(aberto.id, f.db, dia);
    await abrirCaixa(0, f.db, diaSeguinte);
    await assert.rejects(cancelarFechamentoCaixa(aberto.id, f.db, diaSeguinte), /outro caixa aberto/i);
  } finally { await f.close(); }
});

test("caixa aberto continua aceitando operações depois da meia-noite e bloqueia nova abertura", async () => {
  const f = await createTestDb();
  try {
    const aberto = await abrirCaixa(1000, f.db, dia);
    await assert.rejects(abrirCaixa(0, f.db, diaSeguinte), /feche o caixa anterior/i);
    assert.equal((await f.db.transaction((tx) => exigirCaixaAberto(tx, diaSeguinte))).id, aberto.id);
    assert.equal((await f.db.select().from(caixaSessao)).length, 1);
  } finally { await f.close(); }
});

test("gate aceita transação atual e recusa dia fechado", async () => {
  const f = await createTestDb();
  try {
    const aberto = await abrirCaixa(0, f.db, dia);
    assert.equal((await f.db.transaction((tx) => exigirCaixaAberto(tx, dia))).id, aberto.id);
    await fecharCaixa(aberto.id, f.db, dia);
    await assert.rejects(f.db.transaction((tx) => exigirCaixaAberto(tx, dia)), /caixa fechado/i);
  } finally { await f.close(); }
});

test("fechamento fotografa parcelas confirmadas sem exigir contagem física", async () => {
  const f = await createTestDb();
  try {
    const aberto = await abrirCaixa(1000, f.db, dia);
    await registrarRecebimento(f, aberto.id, dia, [{ formaPagamento: "dinheiro", valorCentavos: 800 }, { formaPagamento: "pix", valorCentavos: 300 }], "confirmado", { recebido: 1000, troco: 200 });
    await registrarRecebimento(f, aberto.id, dia, [{ formaPagamento: "cartao", valorCentavos: 500 }]);
    await registrarRecebimento(f, aberto.id, dia, [{ formaPagamento: "dinheiro", valorCentavos: 900 }], "estornado");
    const fechamento = await fecharCaixa(aberto.id, f.db, dia, 1200);
    assert.equal(fechamento.totalDinheiroCentavos, 800);
    assert.equal(fechamento.totalPixCentavos, 300);
    assert.equal(fechamento.totalCartaoCentavos, 500);
    assert.equal(fechamento.valorEsperadoDinheiroCentavos, 1800);
    assert.equal(fechamento.valorContadoCentavos, 600);
    assert.equal(fechamento.diferencaCentavos, -1200);
    assert.equal((await obterCaixaAtual(f.db, dia))?.sessao.status, "fechado");
  } finally { await f.close(); }
});

test("recusa retirada maior que o dinheiro físico esperado no caixa", async () => {
  const f = await createTestDb();
  try {
    const aberto = await abrirCaixa(1000, f.db, dia);
    await registrarRecebimento(f, aberto.id, dia, [{ formaPagamento: "dinheiro", valorCentavos: 500 }]);
    await assert.rejects(fecharCaixa(aberto.id, f.db, dia, 2000), /retirado.*maior/i);
    assert.equal((await f.db.select().from(caixaSessao).where(eq(caixaSessao.id, aberto.id)))[0]?.status, "aberto");
  } finally { await f.close(); }
});

test("sangria reduz apenas o dinheiro físico esperado e é considerada no fechamento", async () => {
  const f = await createTestDb();
  try {
    const aberto = await abrirCaixa(1000, f.db, dia);
    await registrarRecebimento(f, aberto.id, dia, [{ formaPagamento: "dinheiro", valorCentavos: 800 }, { formaPagamento: "pix", valorCentavos: 500 }]);
    const sangria = await registrarSangria({ caixaId: aberto.id, valorCentavos: 500, motivo: "Cofre" }, f.db, dia);
    const resumo = await obterResumoOperacionalCaixa(aberto, f.db);
    assert.equal(sangria.motivo, "Cofre");
    assert.equal((await f.db.select().from(sangriaCaixa)).length, 1);
    assert.equal(resumo.totalDinheiroCentavos, 800);
    assert.equal(resumo.totalSangriasCentavos, 500);
    assert.equal(resumo.dinheiroFisicoEsperadoCentavos, 1300);
    const fechado = await fecharCaixa(aberto.id, f.db, dia, 300);
    assert.equal(fechado.valorEsperadoDinheiroCentavos, 1300);
    assert.equal(fechado.valorContadoCentavos, 1000);
  } finally { await f.close(); }
});

test("recusa sangria acima do dinheiro físico disponível", async () => {
  const f = await createTestDb();
  try {
    const aberto = await abrirCaixa(1000, f.db, dia);
    await assert.rejects(registrarSangria({ caixaId: aberto.id, valorCentavos: 1001, motivo: "Cofre" }, f.db, dia), /sangria.*maior/i);
    assert.equal((await f.db.select().from(sangriaCaixa)).length, 0);
  } finally { await f.close(); }
});

test("resumo separa vendido, recebido e pendente da sessão com FIFO", async () => {
  const f = await createTestDb();
  try {
    const caixa = await abrirCaixa(0, f.db, dia);
    const [itemCatalogo] = await f.db.insert(produto).values({ nome: "Litrão", preco: 12, tipoEstoque: "unidade" }).returning();
    const [conta] = await f.db.insert(comanda).values({ identificador: "Cliente" }).returning();
    assert.ok(itemCatalogo); assert.ok(conta);
    const [antigo] = await f.db.insert(comandaLancamento).values({ comandaId: conta.id, tipo: "debito", valorCentavos: 400, descricao: "Ontem", origemTipo: "teste", createdAt: new Date("2026-10-01T15:00:00Z") }).returning();
    const [venda] = await f.db.insert(consumo).values({ caixaId: caixa.id, idempotencyKey: "resumo", totalBrutoCentavos: 1200, totalFinalCentavos: 1200, createdAt: dia }).returning();
    assert.ok(venda);
    const [item] = await f.db.insert(consumoItem).values({ consumoId: venda.id, produtoId: itemCatalogo.id, nomeProduto: itemCatalogo.nome, quantidade: 1, precoUnitarioCentavos: 1200, subtotalCentavos: 1200 }).returning();
    const [debito] = await f.db.insert(comandaLancamento).values({ comandaId: conta.id, tipo: "debito", valorCentavos: 700, descricao: "Hoje", origemTipo: "consumo", origemId: venda.id, createdAt: dia }).returning();
    assert.ok(item); assert.ok(debito); assert.ok(antigo);
    await f.db.insert(rateio).values({ consumoItemId: item.id, destino: "comanda", valorCentavos: 700, comandaId: conta.id, comandaLancamentoId: debito.id });
    await f.db.insert(comandaLancamento).values({ comandaId: conta.id, tipo: "credito", valorCentavos: 500, descricao: "Recebimento", origemTipo: "teste", createdAt: dia });
    await registrarRecebimento(f, caixa.id, dia, [{ formaPagamento: "pix", valorCentavos: 500 }]);
    const resumo = await obterResumoOperacionalCaixa(caixa, f.db);
    assert.equal(resumo.totalVendidoCentavos, 1200);
    assert.equal(resumo.totalRecebidoCentavos, 500);
    assert.equal(resumo.totalPendenteSessaoCentavos, 600);
    assert.equal(resumo.comandasPendentes, 1);
    assert.equal(antigo.id < debito.id, true);
  } finally { await f.close(); }
});

test("despesa e compra afetam resultado mensal, sem alterar caixa físico; pendência é separada", async () => {
  const f = await createTestDb();
  try {
    const aberto = await abrirCaixa(2000, f.db, dia);
    await registrarRecebimento(f, aberto.id, dia, [{ formaPagamento: "dinheiro", valorCentavos: 1500 }, { formaPagamento: "pix", valorCentavos: 500 }]);
    await f.db.insert(despesa).values({ descricao: "Energia", categoria: "Operação", valorCentavos: 300, data: "2026-10-02" });
    await f.db.insert(compraEstoque).values({ data: "2026-10-02", custoTotalCentavos: 700 });
    await f.db.insert(despesa).values({ descricao: "Outro mês", categoria: "Operação", valorCentavos: 900, data: "2026-09-30" });
    const [pessoa] = await f.db.insert(cliente).values({ nome: "Ana" }).returning();
    assert.ok(pessoa);
    const [conta] = await f.db.insert(comanda).values({ identificador: "Mesa 1", clienteId: pessoa.id }).returning();
    assert.ok(conta);
    await f.db.insert(comandaLancamento).values({ comandaId: conta.id, tipo: "debito", valorCentavos: 1200, descricao: "Consumo", origemTipo: "teste" });
    const resumo = await obterResumoMensal("2026-10", f.db);
    assert.equal(resumo.totalRecebidoCentavos, 2000);
    assert.equal(resumo.despesasCentavos, 300);
    assert.equal(resumo.comprasCentavos, 700);
    assert.equal(resumo.resultadoCentavos, 1000);
    assert.equal(resumo.pendenteComandasCentavos, 1200);
    const fechado = await fecharCaixa(aberto.id, f.db, dia);
    assert.equal(fechado.valorEsperadoDinheiroCentavos, 3500);
    assert.equal((await f.db.select().from(caixaSessao).where(eq(caixaSessao.id, aberto.id)))[0]?.diferencaCentavos, 0);
  } finally { await f.close(); }
});

test("despesas realizadas podem ser criadas, editadas e excluídas com valores seguros", async () => {
  const f = await createTestDb();
  try {
    await assert.rejects(criarDespesa({ descricao: "Inválida", categoria: "Geral", valorCentavos: Number.MAX_SAFE_INTEGER + 1, data: "2026-10-02" }, f.db), /centavos/i);
    const criada = await criarDespesa({ descricao: "  Energia  ", categoria: "  Operação  ", valorCentavos: 300, data: "2026-10-02" }, f.db);
    assert.ok(criada);
    assert.equal((await listarDespesas("2026-10", f.db))[0]?.descricao, "Energia");
    const atualizada = await atualizarDespesa(criada.id, { descricao: "Água", categoria: "Operação", valorCentavos: 450, data: "2026-10-03" }, f.db);
    assert.equal(atualizada.valorCentavos, 450);
    assert.equal((await obterResumoMensal("2026-10", f.db)).despesasCentavos, 450);
    await excluirDespesa(criada.id, f.db);
    assert.equal((await obterResumoMensal("2026-10", f.db)).despesasCentavos, 0);
  } finally { await f.close(); }
});

test("aba antiga do caixa A não fecha caixa B após a virada do dia", async () => {
  const f = await createTestDb();
  try {
    const caixaA = await abrirCaixa(1000, f.db, dia);
    await fecharCaixa(caixaA.id, f.db, dia);
    const caixaB = await abrirCaixa(2000, f.db, diaSeguinte);
    await assert.rejects(fecharCaixa(caixaA.id, f.db, diaSeguinte), /caixa.*aberto|conflito/i);
    assert.equal((await f.db.select().from(caixaSessao).where(eq(caixaSessao.id, caixaB.id)))[0]?.status, "aberto");
  } finally { await f.close(); }
});

test("replay do fechamento não altera outra sessão aberta", async () => {
  const f = await createTestDb();
  try {
    const caixaA = await abrirCaixa(0, f.db, dia);
    await fecharCaixa(caixaA.id, f.db, dia);
    const caixaB = await abrirCaixa(500, f.db, diaSeguinte);
    await assert.rejects(fecharCaixa(caixaA.id, f.db, diaSeguinte), /caixa.*aberto|conflito/i);
    const sessaoB = (await f.db.select().from(caixaSessao).where(eq(caixaSessao.id, caixaB.id)))[0];
    assert.equal(sessaoB?.status, "aberto");
    assert.equal(sessaoB?.valorContadoCentavos, null);
  } finally { await f.close(); }
});

test("ano e mês rejeitam limites fora do contrato e preservam a fronteira exclusiva de dezembro", async () => {
  const f = await createTestDb();
  try {
    await assert.rejects(obterResumoMensal("0009-01", f.db), /mês inválido/i);
    await assert.rejects(obterResumoMensal("9999-12", f.db), /mês inválido/i);
    await assert.rejects(listarDespesas("9999-01", f.db), /mês inválido/i);
    await f.db.insert(despesa).values({ descricao: "Dezembro", categoria: "Geral", valorCentavos: 100, data: "9998-12-31" });
    await f.db.insert(despesa).values({ descricao: "Janeiro", categoria: "Geral", valorCentavos: 200, data: "9999-01-01" });
    assert.equal((await obterResumoMensal("9998-12", f.db)).despesasCentavos, 100);
  } finally { await f.close(); }
});
