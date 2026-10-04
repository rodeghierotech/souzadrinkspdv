import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createTestDb } from "../../test/create-test-db";
import { cliente, comanda, comandaItem, comandaLancamento, movimentoEstoque, produto, produtoApresentacao, recebimento, recebimentoParcela } from "../../db/schema";
import { abrirCaixa, fecharCaixa } from "./cash-register-service";
import { buscarClientes, cancelarComanda, criarClienteEComanda, estornarRecebimento, obterExtratoComanda, obterItensComanda, receberComanda, removerCobranca, removerItemLegado } from "./command-service";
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
    assert.equal(buscarClientes(" joão ", f.db).length, 2);
  } finally { f.close(); }
});

test("caixa fechado bloqueia cancelamento, remoções e estorno dentro da transação", () => {
  const f = createTestDb();
  try {
    const caixa = abrirCaixa(0, f.db, agora);
    const conta = criarClienteEComanda({ nome: "Gate" }, f.db, agora).comanda;
    const p = f.db.insert(produto).values({ nome: "Legado", preco: 10 }).returning().get();
    const item = f.db.insert(comandaItem).values({ comandaId: conta.id, produtoId: p.id, quantidade: 1, precoUnitario: 10, subtotal: 10 }).returning().get();
    f.db.insert(comandaLancamento).values({ comandaId: conta.id, tipo: "debito", valorCentavos: 1000, descricao: "Consumo", origemTipo: "teste", origemId: 1, createdAt: agora }).run();
    const pago = receberComanda({ comandaId: conta.id, idempotencyKey: "gate-recebimento", valorCentavos: 500, parcelas: [{ formaPagamento: "pix", valorCentavos: 500 }] }, f.db, agora);
    fecharCaixa(caixa.id, 0, undefined, f.db, agora);
    assert.throws(() => cancelarComanda(conta.id, f.db, agora), /caixa/i);
    assert.throws(() => removerItemLegado(conta.id, item.id, true, f.db, agora), /caixa/i);
    assert.throws(() => removerCobranca(conta.id, 1, f.db, agora), /caixa/i);
    assert.throws(() => estornarRecebimento(conta.id, pago.recebimento.id, f.db, agora), /caixa/i);
    assert.ok(f.db.select().from(comandaItem).where(eq(comandaItem.id, item.id)).get());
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

test("falha tardia após parcelas e crédito reverte recebimento, crédito, espelho e status", () => {
  const f = fixture();
  try {
    f.sqlite.exec("CREATE TRIGGER falha_recebimento AFTER UPDATE OF total ON comanda BEGIN SELECT RAISE(ABORT, 'falha tardia'); END;");
    assert.throws(() => receberComanda({ comandaId: f.conta.id, idempotencyKey: "falha", valorCentavos: 1000, parcelas: [{ formaPagamento: "pix", valorCentavos: 1000 }] }, f.db, agora));
    assert.equal(f.db.select().from(recebimento).all().length, 0);
    assert.equal(f.db.select().from(recebimentoParcela).all().length, 0);
    assert.equal(f.db.select().from(comandaLancamento).all().length, 1);
    assert.equal(obterExtratoComanda(f.conta.id, f.db).saldoCentavos, 1000);
    const conta = f.db.select().from(comanda).where(eq(comanda.id, f.conta.id)).get()!;
    assert.equal(conta.status, "aberta"); assert.equal(conta.total, 10);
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
    f.db.insert(comandaItem).values({ comandaId: conta.id, produtoId: p.id, quantidade: 1, precoUnitario: 10, subtotal: 10 }).run();
    f.db.update(comanda).set({ total: 999 }).where(eq(comanda.id, conta.id)).run();
    const input = { idempotencyKey: "item-1", itens: [{ produtoId: p.id, apresentacaoId: a.id, quantidade: 1, comandaIntegralId: conta.id }], parcelas: [] };
    await finalizarConsumo(input, f.db, agora);
    const movimentosAposPrimeiro = f.db.select().from(movimentoEstoque).all().length;
    await finalizarConsumo(input, f.db, agora);
    const debito = f.db.select().from(comandaLancamento).get()!;
    assert.equal(f.db.select().from(comandaLancamento).all().length, 1);
    assert.equal(f.db.select().from(movimentoEstoque).all().length, movimentosAposPrimeiro);
    assert.equal(f.db.select().from(comanda).where(eq(comanda.id, conta.id)).get()!.total, 10);
    const itens = obterItensComanda(conta.id, f.db);
    assert.equal(itens.length, 2); assert.deepEqual(itens.map((item) => item.origem).sort(), ["consumo", "legado"]);
    assert.equal(itens.find((item) => item.origem === "legado")!.acao?.tipo, "item_legado");
    const projetado = itens.find((item) => item.origem === "consumo")!;
    assert.equal(projetado.acao?.tipo, "consumo_inteiro"); assert.ok(projetado.id < 0); assert.equal(projetado.lancamentoId, debito.id);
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
    assert.throws(() => removerCobranca(a.id, debito.id, f.db, agora), /compartilhado|exclusivamente/i);
  } finally { f.close(); }
});

test("consumo exclusivo multi-item expõe uma única ação, inclui item final zero e reverte todos os movimentos", async () => {
  const f = createTestDb();
  try {
    abrirCaixa(0, f.db, agora);
    const conta = criarClienteEComanda({ nome: "Exclusiva" }, f.db, agora).comanda;
    const p1 = f.db.insert(produto).values({ nome: "Brinde", preco: 0.01, tipoEstoque: "unidade" }).returning().get();
    const p2 = f.db.insert(produto).values({ nome: "Produto A", preco: 4.99, tipoEstoque: "unidade" }).returning().get();
    const p3 = f.db.insert(produto).values({ nome: "Produto B", preco: 5, tipoEstoque: "unidade" }).returning().get();
    for (const p of [p1, p2, p3]) f.db.insert(movimentoEstoque).values({ produtoId: p.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 1, tipoMovimento: "saldo_inicial" }).run();
    await finalizarConsumo({ idempotencyKey: "multi", descontoCentavos: 998, itens: [{ produtoId: p1.id, quantidade: 1, comandaIntegralId: conta.id }, { produtoId: p2.id, quantidade: 1, comandaIntegralId: conta.id }, { produtoId: p3.id, quantidade: 1, comandaIntegralId: conta.id }], parcelas: [] }, f.db, agora);
    const debito = f.db.select().from(comandaLancamento).where(eq(comandaLancamento.comandaId, conta.id)).get()!;
    const itens = obterItensComanda(conta.id, f.db);
    assert.equal(itens.length, 2); assert.equal(itens.filter((item) => item.acao?.tipo === "consumo_inteiro").length, 1); assert.ok(itens.every((item) => item.origem === "consumo"));
    removerCobranca(conta.id, debito.id, f.db, agora);
    assert.equal(f.db.select().from(movimentoEstoque).all().filter((m) => m.tipoMovimento === "estorno").length, 3);
    assert.equal(obterExtratoComanda(conta.id, f.db).saldoCentavos, 0);
  } finally { f.close(); }
});

test("rateios repetidos do mesmo item para a mesma comanda formam uma linha e estorno exclusivo", async () => {
  const f = createTestDb();
  try {
    abrirCaixa(0, f.db, agora);
    const conta = criarClienteEComanda({ nome: "Única" }, f.db, agora).comanda;
    const p = f.db.insert(produto).values({ nome: "Produto", preco: 10, tipoEstoque: "sem_controle" }).returning().get();
    await finalizarConsumo({ idempotencyKey: "duas-partes", itens: [{ produtoId: p.id, quantidade: 1, rateios: [{ destino: "comanda", comandaId: conta.id, valorCentavos: 400 }, { destino: "comanda", comandaId: conta.id, valorCentavos: 600 }] }], parcelas: [] }, f.db, agora);
    const itens = obterItensComanda(conta.id, f.db);
    assert.equal(itens.length, 1); assert.equal(itens[0].subtotal, 10); assert.equal(itens[0].acao?.tipo, "consumo_inteiro");
    removerCobranca(conta.id, itens[0].lancamentoId!, f.db, agora);
    assert.equal(obterExtratoComanda(conta.id, f.db).saldoCentavos, 0);
  } finally { f.close(); }
});

test("remoção legada e sincronização do mirror revertem juntas em falha tardia", () => {
  const f = fixture();
  try {
    const p = f.db.insert(produto).values({ nome: "Legado", preco: 10 }).returning().get();
    const item = f.db.insert(comandaItem).values({ comandaId: f.conta.id, produtoId: p.id, quantidade: 2, precoUnitario: 10, subtotal: 20 }).returning().get();
    f.sqlite.exec("CREATE TRIGGER falha_mirror AFTER UPDATE OF total ON comanda BEGIN SELECT RAISE(ABORT, 'falha mirror'); END;");
    assert.throws(() => removerItemLegado(f.conta.id, item.id, true, f.db, agora));
    assert.equal(f.db.select().from(comandaItem).where(eq(comandaItem.id, item.id)).get()!.quantidade, 2);
    assert.equal(f.db.select().from(comanda).where(eq(comanda.id, f.conta.id)).get()!.total, 10);
  } finally { f.close(); }
});

test("decremento legado rejeita subtotal fora de inteiro seguro sem escrita", () => {
  const f = fixture();
  try {
    const p = f.db.insert(produto).values({ nome: "Caro", preco: 1 }).returning().get();
    const item = f.db.insert(comandaItem).values({ comandaId: f.conta.id, produtoId: p.id, quantidade: 2, precoUnitario: Number.MAX_SAFE_INTEGER, subtotal: Number.MAX_SAFE_INTEGER }).returning().get();
    assert.throws(() => removerItemLegado(f.conta.id, item.id, false, f.db, agora), /seguro|Preço/i);
    assert.equal(f.db.select().from(comandaItem).where(eq(comandaItem.id, item.id)).get()!.quantidade, 2);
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
