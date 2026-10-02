import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createTestDb } from "../../test/create-test-db";
import { caixaSessao, cliente, comanda, comandaLancamento, movimentoEstoque, produto, produtoApresentacao, recebimento, recebimentoParcela } from "../../db/schema";
import { abrirCaixa } from "./cash-register-service";
import { cancelarComanda, criarClienteEComanda, estornarRecebimento, obterExtratoComanda, receberComanda, removerCobranca } from "./command-service";
import { finalizarConsumo } from "./sales-service";

const agora = new Date("2026-10-02T15:00:00Z");
function fixture() {
  const f = createTestDb();
  abrirCaixa(0, f.db, agora);
  const conta = criarClienteEComanda({ nome: "Ana" }, f.db, agora).comanda;
  f.db.insert(comandaLancamento).values({ comandaId: conta.id, tipo: "debito", valorCentavos: 1000, descricao: "Consumo", origemTipo: "teste", origemId: 1, createdAt: agora }).run();
  f.db.update(comanda).set({ total: 10 }).where(eq(comanda.id, conta.id)).run();
  return { ...f, conta };
}

test("busca nominal normaliza somente a consulta e não mescla homônimos", () => {
  const f = createTestDb();
  try {
    criarClienteEComanda({ nome: "João" }, f.db, agora);
    criarClienteEComanda({ nome: "JOAO" }, f.db, agora);
    assert.equal(f.db.select().from(cliente).all().length, 2);
  } finally { f.close(); }
});

test("recebimento parcial mantém aberta, misto exige soma exata e quitação fecha", () => {
  const f = fixture();
  try {
    const parcial = receberComanda({ comandaId: f.conta.id, idempotencyKey: "r1", valorCentavos: 400, parcelas: [{ formaPagamento: "dinheiro", valorCentavos: 100 }, { formaPagamento: "pix", valorCentavos: 300 }], valorRecebidoDinheiroCentavos: 100 }, f.db, agora);
    assert.equal(parcial.comanda.status, "aberta");
    assert.equal(parcial.saldoCentavos, 600);
    assert.throws(() => receberComanda({ comandaId: f.conta.id, idempotencyKey: "ruim", valorCentavos: 600, parcelas: [{ formaPagamento: "pix", valorCentavos: 599 }] }, f.db, agora));
    assert.equal(receberComanda({ comandaId: f.conta.id, idempotencyKey: "r2", valorCentavos: 600, parcelas: [{ formaPagamento: "cartao", valorCentavos: 600 }] }, f.db, agora).comanda.status, "fechada");
  } finally { f.close(); }
});

test("centavos inválidos e pagamento maior que o saldo não gravam", () => {
  const f = fixture();
  try {
    const antes = f.db.select().from(recebimento).all().length;
    for (const valorCentavos of [0, -1, Number.MAX_SAFE_INTEGER + 1, 1001]) assert.throws(() => receberComanda({ comandaId: f.conta.id, idempotencyKey: `x${valorCentavos}`, valorCentavos, parcelas: [{ formaPagamento: "pix", valorCentavos }] }, f.db, agora));
    assert.equal(f.db.select().from(recebimento).all().length, antes);
  } finally { f.close(); }
});

test("falha após parcela reverte recebimento, crédito, espelho e status", () => {
  const f = fixture();
  try {
    f.sqlite.exec("CREATE TRIGGER falha_recebimento AFTER INSERT ON recebimento_parcela BEGIN SELECT RAISE(ABORT, 'falha'); END;");
    assert.throws(() => receberComanda({ comandaId: f.conta.id, idempotencyKey: "falha", valorCentavos: 1000, parcelas: [{ formaPagamento: "pix", valorCentavos: 1000 }] }, f.db, agora));
    assert.equal(f.db.select().from(recebimento).all().length, 0);
    assert.equal(obterExtratoComanda(f.conta.id, f.db).saldoCentavos, 1000);
    assert.equal(f.db.select().from(comanda).where(eq(comanda.id, f.conta.id)).get()!.status, "aberta");
  } finally { f.close(); }
});

test("retry estável de item não duplica estoque nem débito e remoção estorna uma vez", async () => {
  const f = createTestDb();
  try {
    abrirCaixa(0, f.db, agora);
    const conta = criarClienteEComanda({ nome: "Bia" }, f.db, agora).comanda;
    const p = f.db.insert(produto).values({ nome: "Cerveja", preco: 10, tipoEstoque: "unidade" }).returning().get();
    const a = f.db.insert(produtoApresentacao).values({ produtoId: p.id, nome: "Unidade", unidade: "unidade", tipoSaldo: "unidades_fechadas", fatorBase: 1 }).returning().get();
    f.db.insert(movimentoEstoque).values({ produtoId: p.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 5, tipoMovimento: "saldo_inicial" }).run();
    const input = { idempotencyKey: "item-1", itens: [{ produtoId: p.id, apresentacaoId: a.id, quantidade: 1, comandaIntegralId: conta.id }], parcelas: [] };
    await finalizarConsumo(input, f.db, agora); await finalizarConsumo(input, f.db, agora);
    const debito = f.db.select().from(comandaLancamento).get()!;
    assert.equal(f.db.select().from(comandaLancamento).all().length, 1);
    removerCobranca(conta.id, debito.id, f.db, agora);
    assert.equal(removerCobranca(conta.id, debito.id, f.db, agora).saldoCentavos, 0);
  } finally { f.close(); }
});

test("estorno de recebimento reabre comanda e remoção é bloqueada enquanto geraria crédito", () => {
  const f = fixture();
  try {
    const pago = receberComanda({ comandaId: f.conta.id, idempotencyKey: "r", valorCentavos: 1000, parcelas: [{ formaPagamento: "pix", valorCentavos: 1000 }] }, f.db, agora);
    const debito = f.db.select().from(comandaLancamento).where(eq(comandaLancamento.tipo, "debito")).get()!;
    assert.throws(() => removerCobranca(f.conta.id, debito.id, f.db, agora));
    assert.throws(() => cancelarComanda(f.conta.id, f.db, agora));
    const estornado = estornarRecebimento(f.conta.id, pago.recebimento.id, f.db, agora);
    assert.equal(estornado.comanda.status, "aberta");
    assert.equal(estornado.saldoCentavos, 1000);
  } finally { f.close(); }
});

test("consumo dividido não permite estornar estoque compartilhado por uma cobrança", async () => {
  const f = createTestDb();
  try {
    abrirCaixa(0, f.db, agora);
    const a = criarClienteEComanda({ nome: "A" }, f.db, agora).comanda;
    const b = criarClienteEComanda({ nome: "B" }, f.db, agora).comanda;
    const p = f.db.insert(produto).values({ nome: "Litrão", preco: 10, tipoEstoque: "sem_controle" }).returning().get();
    await finalizarConsumo({ idempotencyKey: "dividido", itens: [{ produtoId: p.id, quantidade: 1, rateios: [{ destino: "comanda", comandaId: a.id, valorCentavos: 500 }, { destino: "comanda", comandaId: b.id, valorCentavos: 500 }] }], parcelas: [] }, f.db, agora);
    const debito = f.db.select().from(comandaLancamento).where(eq(comandaLancamento.comandaId, a.id)).get()!;
    assert.throws(() => removerCobranca(a.id, debito.id, f.db, agora), /dividido/i);
  } finally { f.close(); }
});

test("comanda legada aberta sem ledger possui saldo zero e agregados são seguros", () => {
  const f = createTestDb();
  try {
    const c = f.db.insert(comanda).values({ identificador: "Legada", total: 99 }).returning().get();
    assert.equal(obterExtratoComanda(c.id, f.db).saldoCentavos, 0);
    f.db.insert(comandaLancamento).values({ comandaId: c.id, tipo: "debito", valorCentavos: Number.MAX_SAFE_INTEGER, descricao: "Limite", origemTipo: "teste" }).run();
    f.db.insert(comandaLancamento).values({ comandaId: c.id, tipo: "debito", valorCentavos: 1, descricao: "Overflow", origemTipo: "teste" }).run();
    assert.throws(() => obterExtratoComanda(c.id, f.db), /seguro/i);
  } finally { f.close(); }
});
