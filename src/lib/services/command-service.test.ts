import assert from "node:assert/strict";
import test from "node:test";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "../../test/create-test-db";
import { cliente, comanda, comandaItem, comandaLancamento, consumo, movimentoEstoque, produto, produtoApresentacao, recebimento, recebimentoParcela } from "../../db/schema.postgres";
import { abrirCaixa, fecharCaixa } from "./cash-register-service";
import { buscarClientes, cancelarComanda, criarClienteEComanda, estornarRecebimento, obterExtratoComanda, obterItensComanda, receberComanda, removerCobranca, removerItemLegado } from "./command-service";
import { finalizarConsumo } from "./sales-service";

const agora = new Date("2026-10-02T15:00:00Z");
async function fixture() {
  const f = await createTestDb();
  await abrirCaixa(0, f.db, agora);
  const { comanda: conta } = await criarClienteEComanda({ nome: "Ana" }, f.db, agora);
  await f.db.insert(comandaLancamento).values({ comandaId: conta.id, tipo: "debito", valorCentavos: 1000, descricao: "Consumo", origemTipo: "teste", origemId: 1, createdAt: agora });
  await f.db.update(comanda).set({ total: 10 }).where(eq(comanda.id, conta.id));
  return { ...f, conta };
}

test("busca nominal normaliza somente a consulta e não mescla homônimos", async () => {
  const f = await createTestDb();
  try {
    await criarClienteEComanda({ nome: "João" }, f.db, agora);
    await criarClienteEComanda({ nome: "JOAO" }, f.db, agora);
    assert.equal((await f.db.select().from(cliente)).length, 2);
    assert.equal((await buscarClientes(" joão ", f.db)).length, 2);
  } finally { await f.close(); }
});

test("caixa fechado bloqueia cancelamento, remoções e estorno dentro da transação", async () => {
  const f = await createTestDb();
  try {
    const caixa = await abrirCaixa(0, f.db, agora);
    const { comanda: conta } = await criarClienteEComanda({ nome: "Gate" }, f.db, agora);
    const [p] = await f.db.insert(produto).values({ nome: "Legado", preco: 10 }).returning(); assert.ok(p);
    const [item] = await f.db.insert(comandaItem).values({ comandaId: conta.id, produtoId: p.id, quantidade: 1, precoUnitario: 10, subtotal: 10 }).returning(); assert.ok(item);
    await f.db.insert(comandaLancamento).values({ comandaId: conta.id, tipo: "debito", valorCentavos: 1000, descricao: "Consumo", origemTipo: "teste", origemId: 1, createdAt: agora });
    const pago = await receberComanda({ comandaId: conta.id, idempotencyKey: "gate-recebimento", valorCentavos: 500, parcelas: [{ formaPagamento: "pix", valorCentavos: 500 }] }, f.db, agora);
    await fecharCaixa(caixa.id, f.db, agora);
    await assert.rejects(cancelarComanda(conta.id, f.db, agora), /caixa/i);
    await assert.rejects(removerItemLegado(conta.id, item.id, true, f.db, agora), /caixa/i);
    await assert.rejects(removerCobranca(conta.id, 1, f.db, agora), /caixa/i);
    await assert.rejects(estornarRecebimento(conta.id, pago.recebimento.id, f.db, agora), /caixa/i);
    assert.ok((await f.db.select().from(comandaItem).where(eq(comandaItem.id, item.id)))[0]);
  } finally { await f.close(); }
});

test("recebimento parcial mantém aberta, misto exige soma exata e quitação fecha", async () => {
  const f = await fixture();
  try {
    const parcial = await receberComanda({ comandaId: f.conta.id, idempotencyKey: "r1", valorCentavos: 400, parcelas: [{ formaPagamento: "dinheiro", valorCentavos: 100 }, { formaPagamento: "pix", valorCentavos: 300 }], valorRecebidoDinheiroCentavos: 100 }, f.db, agora);
    assert.equal(parcial.comanda.status, "aberta");
    assert.equal(parcial.saldoCentavos, 600);
    await assert.rejects(receberComanda({ comandaId: f.conta.id, idempotencyKey: "ruim", valorCentavos: 600, parcelas: [{ formaPagamento: "pix", valorCentavos: 599 }] }, f.db, agora));
    assert.equal((await receberComanda({ comandaId: f.conta.id, idempotencyKey: "r2", valorCentavos: 600, parcelas: [{ formaPagamento: "cartao", tipoCartao: "credito", valorCentavos: 600 }] }, f.db, agora)).comanda.status, "fechada");
  } finally { await f.close(); }
});

test("centavos inválidos e pagamento maior que o saldo não gravam", async () => {
  const f = await fixture();
  try {
    const antes = (await f.db.select().from(recebimento)).length;
    for (const valorCentavos of [0, -1, Number.MAX_SAFE_INTEGER + 1, 1001]) {
      await assert.rejects(receberComanda({ comandaId: f.conta.id, idempotencyKey: `x${valorCentavos}`, valorCentavos, parcelas: [{ formaPagamento: "pix", valorCentavos }] }, f.db, agora));
    }
    assert.equal((await f.db.select().from(recebimento)).length, antes);
  } finally { await f.close(); }
});

test("falha tardia após parcelas e crédito reverte recebimento, crédito, espelho e status", async () => {
  const f = await fixture();
  try {
    await f.db.execute(sql.raw("CREATE FUNCTION falhar_recebimento_teste() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'falha tardia'; END; $$"));
    await f.db.execute(sql.raw("CREATE TRIGGER falha_recebimento AFTER UPDATE OF total ON comanda FOR EACH ROW EXECUTE FUNCTION falhar_recebimento_teste()"));
    await assert.rejects(receberComanda({ comandaId: f.conta.id, idempotencyKey: "falha", valorCentavos: 1000, parcelas: [{ formaPagamento: "pix", valorCentavos: 1000 }] }, f.db, agora));
    assert.equal((await f.db.select().from(recebimento)).length, 0);
    assert.equal((await f.db.select().from(recebimentoParcela)).length, 0);
    assert.equal((await f.db.select().from(comandaLancamento)).length, 1);
    assert.equal((await obterExtratoComanda(f.conta.id, f.db)).saldoCentavos, 1000);
    const conta = (await f.db.select().from(comanda).where(eq(comanda.id, f.conta.id)))[0];
    assert.ok(conta);
    assert.equal(conta.status, "aberta"); assert.equal(conta.total, 10);
  } finally {
    await f.db.execute(sql.raw("DROP TRIGGER IF EXISTS falha_recebimento ON comanda"));
    await f.db.execute(sql.raw("DROP FUNCTION IF EXISTS falhar_recebimento_teste()"));
    await f.close();
  }
});

test("retry estável de item não duplica estoque nem débito e remoção estorna uma vez", async () => {
  const f = await createTestDb();
  try {
    await abrirCaixa(0, f.db, agora);
    const { comanda: conta } = await criarClienteEComanda({ nome: "Bia" }, f.db, agora);
    const [p] = await f.db.insert(produto).values({ nome: "Cerveja", preco: 10, tipoEstoque: "unidade" }).returning(); assert.ok(p);
    const [a] = await f.db.insert(produtoApresentacao).values({ produtoId: p.id, nome: "Unidade", unidade: "unidade", tipoSaldo: "unidades_fechadas", fatorBase: 1 }).returning(); assert.ok(a);
    await f.db.insert(movimentoEstoque).values({ produtoId: p.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 5, tipoMovimento: "saldo_inicial" });
    await f.db.insert(comandaItem).values({ comandaId: conta.id, produtoId: p.id, quantidade: 1, precoUnitario: 10, subtotal: 10 });
    await f.db.update(comanda).set({ total: 999 }).where(eq(comanda.id, conta.id));
    const input = { idempotencyKey: "item-1", itens: [{ produtoId: p.id, apresentacaoId: a.id, quantidade: 1, comandaIntegralId: conta.id }], parcelas: [] };
    await finalizarConsumo(input, f.db, agora);
    const movimentosAposPrimeiro = (await f.db.select().from(movimentoEstoque)).length;
    await finalizarConsumo(input, f.db, agora);
    const debito = (await f.db.select().from(comandaLancamento))[0]!;
    assert.equal((await f.db.select().from(comandaLancamento)).length, 1);
    assert.equal((await f.db.select().from(movimentoEstoque)).length, movimentosAposPrimeiro);
    assert.equal((await f.db.select().from(comanda).where(eq(comanda.id, conta.id)))[0]!.total, 10);
    const itens = await obterItensComanda(conta.id, f.db);
    assert.equal(itens.length, 2); assert.deepEqual(itens.map((item) => item.origem).sort(), ["consumo", "legado"]);
    assert.equal(itens.find((item) => item.origem === "legado")!.acao?.tipo, "item_legado");
    const projetado = itens.find((item) => item.origem === "consumo")!;
    assert.equal(projetado.acao?.tipo, "consumo_inteiro"); assert.ok(projetado.id < 0); assert.equal(projetado.lancamentoId, debito.id);
    await removerCobranca(conta.id, debito.id, f.db, agora);
    assert.equal((await removerCobranca(conta.id, debito.id, f.db, agora)).saldoCentavos, 0);
  } finally { await f.close(); }
});

test("cancelamento de comanda aberta estorna o consumo pendente e devolve o estoque", async () => {
  const f = await createTestDb();
  try {
    await abrirCaixa(0, f.db, agora);
    const { comanda: conta } = await criarClienteEComanda({ nome: "Cancelamento" }, f.db, agora);
    const [p] = await f.db.insert(produto).values({ nome: "Produto cancelável", preco: 10, tipoEstoque: "unidade" }).returning(); assert.ok(p);
    const [a] = await f.db.insert(produtoApresentacao).values({ produtoId: p.id, nome: "Unidade", unidade: "unidade", tipoSaldo: "unidades_fechadas", fatorBase: 1 }).returning(); assert.ok(a);
    await f.db.insert(movimentoEstoque).values({ produtoId: p.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 2, tipoMovimento: "saldo_inicial" });
    await finalizarConsumo({ idempotencyKey: "cancelar-pendente", itens: [{ produtoId: p.id, apresentacaoId: a.id, quantidade: 1, comandaIntegralId: conta.id }], parcelas: [] }, f.db, agora);

    const resultado = await cancelarComanda(conta.id, f.db, agora);

    assert.equal(resultado.comanda.status, "cancelada");
    assert.equal((await obterExtratoComanda(conta.id, f.db)).saldoCentavos, 0);
    assert.equal((await f.db.select().from(consumo))[0]?.status, "estornado");
    assert.equal((await f.db.select().from(movimentoEstoque)).reduce((saldo, movimento) => saldo + movimento.quantidadeBase, 0), 2);
  } finally { await f.close(); }
});

test("estorno de recebimento reabre comanda e remoção é bloqueada enquanto geraria crédito", async () => {
  const f = await fixture();
  try {
    const pago = await receberComanda({ comandaId: f.conta.id, idempotencyKey: "r", valorCentavos: 1000, parcelas: [{ formaPagamento: "pix", valorCentavos: 1000 }] }, f.db, agora);
    const debito = (await f.db.select().from(comandaLancamento).where(eq(comandaLancamento.tipo, "debito")))[0];
    assert.ok(debito);
    await assert.rejects(removerCobranca(f.conta.id, debito.id, f.db, agora));
    await assert.rejects(cancelarComanda(f.conta.id, f.db, agora));
    const estornado = await estornarRecebimento(f.conta.id, pago.recebimento.id, f.db, agora);
    assert.equal(estornado.comanda.status, "aberta");
    assert.equal(estornado.saldoCentavos, 1000);
  } finally { await f.close(); }
});

test("consumo dividido não permite estornar estoque compartilhado por uma cobrança", async () => {
  const f = await createTestDb();
  try {
    await abrirCaixa(0, f.db, agora);
    const { comanda: a } = await criarClienteEComanda({ nome: "A" }, f.db, agora);
    const { comanda: b } = await criarClienteEComanda({ nome: "B" }, f.db, agora);
    const [p] = await f.db.insert(produto).values({ nome: "Litrão", preco: 10, tipoEstoque: "sem_controle" }).returning(); assert.ok(p);
    await finalizarConsumo({ idempotencyKey: "dividido", itens: [{ produtoId: p.id, quantidade: 1, rateios: [{ destino: "comanda", comandaId: a.id, valorCentavos: 500 }, { destino: "comanda", comandaId: b.id, valorCentavos: 500 }] }], parcelas: [] }, f.db, agora);
    const debito = (await f.db.select().from(comandaLancamento).where(eq(comandaLancamento.comandaId, a.id)))[0]; assert.ok(debito);
    await assert.rejects(removerCobranca(a.id, debito.id, f.db, agora), /compartilhado|exclusivamente/i);
  } finally { await f.close(); }
});

test("consumo exclusivo multi-item expõe uma única ação, inclui item final zero e reverte todos os movimentos", async () => {
  const f = await createTestDb();
  try {
    await abrirCaixa(0, f.db, agora);
    const { comanda: conta } = await criarClienteEComanda({ nome: "Exclusiva" }, f.db, agora);
    const [p1] = await f.db.insert(produto).values({ nome: "Brinde", preco: 0.01, tipoEstoque: "unidade" }).returning();
    const [p2] = await f.db.insert(produto).values({ nome: "Produto A", preco: 4.99, tipoEstoque: "unidade" }).returning();
    const [p3] = await f.db.insert(produto).values({ nome: "Produto B", preco: 5, tipoEstoque: "unidade" }).returning();
    assert.ok(p1 && p2 && p3);
    for (const p of [p1, p2, p3]) await f.db.insert(movimentoEstoque).values({ produtoId: p.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 1, tipoMovimento: "saldo_inicial" });
    await finalizarConsumo({ idempotencyKey: "multi", descontoCentavos: 998, itens: [{ produtoId: p1.id, quantidade: 1, comandaIntegralId: conta.id }, { produtoId: p2.id, quantidade: 1, comandaIntegralId: conta.id }, { produtoId: p3.id, quantidade: 1, comandaIntegralId: conta.id }], parcelas: [] }, f.db, agora);
    const debito = (await f.db.select().from(comandaLancamento).where(eq(comandaLancamento.comandaId, conta.id)))[0]!;
    const itens = await obterItensComanda(conta.id, f.db);
    assert.equal(itens.length, 2); assert.equal(itens.filter((item) => item.acao?.tipo === "consumo_inteiro").length, 1); assert.ok(itens.every((item) => item.origem === "consumo"));
    await removerCobranca(conta.id, debito.id, f.db, agora);
    assert.equal((await f.db.select().from(movimentoEstoque)).filter((m) => m.tipoMovimento === "estorno").length, 3);
    assert.equal((await obterExtratoComanda(conta.id, f.db)).saldoCentavos, 0);
  } finally { await f.close(); }
});

test("rateios repetidos do mesmo item para a mesma comanda formam uma linha e estorno exclusivo", async () => {
  const f = await createTestDb();
  try {
    await abrirCaixa(0, f.db, agora);
    const { comanda: conta } = await criarClienteEComanda({ nome: "Única" }, f.db, agora);
    const [p] = await f.db.insert(produto).values({ nome: "Produto", preco: 10, tipoEstoque: "sem_controle" }).returning();
    assert.ok(p);
    await finalizarConsumo({ idempotencyKey: "duas-partes", itens: [{ produtoId: p.id, quantidade: 1, rateios: [{ destino: "comanda", comandaId: conta.id, valorCentavos: 400 }, { destino: "comanda", comandaId: conta.id, valorCentavos: 600 }] }], parcelas: [] }, f.db, agora);
    const itens = await obterItensComanda(conta.id, f.db);
    assert.equal(itens.length, 1); assert.equal(itens[0].subtotal, 10); assert.equal(itens[0].acao?.tipo, "consumo_inteiro");
    await removerCobranca(conta.id, itens[0].lancamentoId!, f.db, agora);
    assert.equal((await obterExtratoComanda(conta.id, f.db)).saldoCentavos, 0);
  } finally { await f.close(); }
});

test("remoção legada e sincronização do mirror revertem juntas em falha tardia", async () => {
  const f = await fixture();
  try {
    const [p] = await f.db.insert(produto).values({ nome: "Legado", preco: 10 }).returning(); assert.ok(p);
    const [item] = await f.db.insert(comandaItem).values({ comandaId: f.conta.id, produtoId: p.id, quantidade: 2, precoUnitario: 10, subtotal: 20 }).returning(); assert.ok(item);
    await f.db.execute(sql.raw("CREATE FUNCTION falhar_mirror_teste() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'falha mirror'; END; $$"));
    await f.db.execute(sql.raw("CREATE TRIGGER falha_mirror AFTER UPDATE OF total ON comanda FOR EACH ROW EXECUTE FUNCTION falhar_mirror_teste()"));
    await assert.rejects(removerItemLegado(f.conta.id, item.id, true, f.db, agora));
    assert.equal((await f.db.select().from(comandaItem).where(eq(comandaItem.id, item.id)))[0]!.quantidade, 2);
    assert.equal((await f.db.select().from(comanda).where(eq(comanda.id, f.conta.id)))[0]!.total, 10);
  } finally {
    await f.db.execute(sql.raw("DROP TRIGGER IF EXISTS falha_mirror ON comanda"));
    await f.db.execute(sql.raw("DROP FUNCTION IF EXISTS falhar_mirror_teste()"));
    await f.close();
  }
});

test("decremento legado rejeita subtotal fora de inteiro seguro sem escrita", async () => {
  const f = await fixture();
  try {
    const [p] = await f.db.insert(produto).values({ nome: "Caro", preco: 1 }).returning(); assert.ok(p);
    const [item] = await f.db.insert(comandaItem).values({ comandaId: f.conta.id, produtoId: p.id, quantidade: 2, precoUnitario: Number.MAX_SAFE_INTEGER, subtotal: Number.MAX_SAFE_INTEGER }).returning(); assert.ok(item);
    await assert.rejects(removerItemLegado(f.conta.id, item.id, false, f.db, agora), /seguro|Preço/i);
    assert.equal((await f.db.select().from(comandaItem).where(eq(comandaItem.id, item.id)))[0]!.quantidade, 2);
  } finally { await f.close(); }
});

test("comanda legada aberta sem ledger possui saldo zero e agregados são seguros", async () => {
  const f = await createTestDb();
  try {
    const [c] = await f.db.insert(comanda).values({ identificador: "Legada", total: 99 }).returning(); assert.ok(c);
    assert.equal((await obterExtratoComanda(c.id, f.db)).saldoCentavos, 0);
    await f.db.execute(sql`insert into "comanda_lancamento" ("comanda_id", "tipo", "valor_centavos", "descricao", "origem_tipo") values (${c.id}, 'debito', 9007199254740991, 'Limite', 'teste')`);
    await f.db.insert(comandaLancamento).values({ comandaId: c.id, tipo: "debito", valorCentavos: 1, descricao: "Overflow", origemTipo: "teste" });
    await assert.rejects(obterExtratoComanda(c.id, f.db), /seguro/i);
  } finally { await f.close(); }
});
