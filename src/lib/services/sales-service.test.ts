import assert from "node:assert/strict";
import test from "node:test";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "../../test/create-test-db";
import { caixaSessao, cliente, comanda, comandaLancamento, consumo, consumoItem, consumoItemIngrediente, fichaTecnicaItem, movimentoEstoque, produto, produtoApresentacao, promocao, promocaoProduto, rateio, recebimento, recebimentoParcela, venda, vendaItem } from "../../db/schema.postgres";
import { abrirCaixa, fecharCaixa, obterTotaisCaixa } from "./cash-register-service";
import { obterSaldos } from "./inventory-service";
import { receberComanda } from "./command-service";
import { cancelarConsumo, finalizarConsumo, adaptarVendaLegada, cotarConsumo, type FinalizarConsumoInput } from "./sales-service";
import { validarCadastroEstoque } from "./catalog-validation";

const agora = new Date("2026-10-02T15:00:00Z");
async function fixture(tipoEstoque: "sem_controle" | "unidade" | "liquido" | "preparado" = "unidade", preco = 10) {
  const f = await createTestDb();
  const caixa = await abrirCaixa(0, f.db, agora);
  const [p] = await f.db.insert(produto).values({ nome: "Produto", preco, tipoEstoque, conteudoEmbalagemMl: tipoEstoque === "liquido" ? 1000 : null }).returning();
  assert.ok(p);
  const [a] = await f.db.insert(produtoApresentacao).values({ produtoId: p.id, nome: "Unidade", unidade: "unidade", fatorBase: 1, tipoSaldo: "unidades_fechadas" }).returning();
  assert.ok(a);
  if (tipoEstoque === "unidade" || tipoEstoque === "liquido") await f.db.insert(movimentoEstoque).values({ produtoId: p.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 10, tipoMovimento: "saldo_inicial" });
  const input: FinalizarConsumoInput = { idempotencyKey: "pedido", itens: [{ produtoId: p.id, apresentacaoId: a.id, quantidade: 1, rateios: [{ destino: "pagamento_imediato", valorCentavos: Math.round(preco * 100) }] }], parcelas: [{ formaPagamento: "pix", valorCentavos: Math.round(preco * 100) }] };
  return { ...f, caixa, p, a, input };
}
async function contar(f: Awaited<ReturnType<typeof createTestDb>>) {
  return Promise.all([consumo, consumoItem, consumoItemIngrediente, cliente, comanda, comandaLancamento, rateio, recebimento, recebimentoParcela, movimentoEstoque].map(async (t) => (await f.db.select().from(t)).length));
}

test("cancelar venda imediata estorna pagamento e devolve estoque uma única vez", async () => {
  const f = await fixture();
  try {
    const concluida = await finalizarConsumo(f.input, f.db, agora);
    const cancelada = await cancelarConsumo(concluida.id, f.db, agora);
    assert.equal(cancelada.status, "estornado");
    assert.equal((await f.db.select().from(recebimento))[0]?.status, "estornado");
    assert.equal((await obterSaldos([f.p.id], f.db))[f.p.id].unidadesFechadas, 10);
    assert.equal((await obterTotaisCaixa(f.caixa, f.db)).totalRecebidoCentavos, 0);
    const repetida = await cancelarConsumo(concluida.id, f.db, agora);
    assert.equal(repetida.status, "estornado");
    assert.equal((await f.db.select().from(movimentoEstoque).where(eq(movimentoEstoque.tipoMovimento, "estorno"))).length, 1);
  } finally { await f.close(); }
});

test("cancelar venda de caixa fechado estorna no dia original e recalcula o fechamento", async () => {
  const f = await fixture();
  try {
    const concluida = await finalizarConsumo(f.input, f.db, agora);
    await fecharCaixa(f.caixa.id, f.db, agora);
    await cancelarConsumo(concluida.id, f.db, agora);
    const caixaAjustado = (await f.db.select().from(caixaSessao).where(eq(caixaSessao.id, f.caixa.id)))[0];
    assert.equal((await f.db.select().from(consumo))[0]?.status, "estornado");
    assert.equal((await f.db.select().from(recebimento))[0]?.status, "estornado");
    assert.equal((await obterSaldos([f.p.id], f.db))[f.p.id].unidadesFechadas, 10);
    assert.equal(caixaAjustado?.status, "fechado");
    assert.equal(caixaAjustado?.totalPixCentavos, 0);
    assert.equal(caixaAjustado?.valorEsperadoDinheiroCentavos, 0);
  } finally { await f.close(); }
});

test("um consumo físico pode ser metade recebido e metade debitado em nova comanda", async () => {
  const f = await fixture();
  try {
    f.input.itens[0].rateios = [{ destino: "pagamento_imediato", valorCentavos: 500 }, { destino: "comanda", valorCentavos: 500, novoCliente: { nome: "Ana" } }];
    f.input.parcelas = [{ formaPagamento: "dinheiro", valorCentavos: 300 }, { formaPagamento: "pix", valorCentavos: 200 }];
    f.input.valorRecebidoDinheiroCentavos = 1000;
    const r = await finalizarConsumo(f.input, f.db, agora);
    assert.equal(r.movimentosFisicos.filter((m) => m.origemTipo === "consumo").length, 1);
    assert.equal((await f.db.select().from(comandaLancamento))[0]?.valorCentavos, 500);
    assert.equal((await f.db.select().from(comanda))[0]?.total, 5);
    assert.equal((await f.db.select().from(cliente))[0]?.nome, "Ana");
    assert.equal(r.recebimento?.totalCentavos, 500);
    assert.equal(r.recebimento?.trocoCentavos, 700);
    assert.equal((await f.db.select().from(venda)).length, 0);
    assert.equal((await f.db.select().from(vendaItem)).length, 0);
    assert.equal((await obterTotaisCaixa(f.caixa, f.db)).totalDinheiroCentavos, 300);
    assert.equal((await obterSaldos([f.p.id], f.db))[f.p.id].unidadesFechadas, 9);
  } finally { await f.close(); }
});

test("copão preparado baixa líquidos em ml e gelo em unidade", async () => {
  const f = await createTestDb();
  try {
    await abrirCaixa(0, f.db, agora);
    const [copao] = await f.db.insert(produto).values({ nome: "Copão", preco: 20, tipoEstoque: "preparado" }).returning();
    const [whisky] = await f.db.insert(produto).values({ nome: "Whisky", preco: 80, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000 }).returning();
    const [energetico] = await f.db.insert(produto).values({ nome: "Energético", preco: 12, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000 }).returning();
    const [gelo] = await f.db.insert(produto).values({ nome: "Gelo saborizado", preco: 2, tipoEstoque: "unidade" }).returning();
    assert.ok(copao && whisky && energetico && gelo);
    await f.db.insert(fichaTecnicaItem).values([
      { produtoPreparadoId: copao.id, ingredienteId: whisky.id, quantidadeMl: 100 },
      { produtoPreparadoId: copao.id, ingredienteId: energetico.id, quantidadeMl: 300 },
      { produtoPreparadoId: copao.id, ingredienteId: gelo.id, quantidadeUnidades: 1 },
    ]);
    await f.db.insert(movimentoEstoque).values([
      { produtoId: whisky.id, tipoSaldo: "volume_aberto_ml", quantidadeBase: 100, tipoMovimento: "saldo_inicial" },
      { produtoId: energetico.id, tipoSaldo: "volume_aberto_ml", quantidadeBase: 300, tipoMovimento: "saldo_inicial" },
      { produtoId: gelo.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 1, tipoMovimento: "saldo_inicial" },
    ]);
    const resultado = await finalizarConsumo({ idempotencyKey: "copao-com-gelo", itens: [{ produtoId: copao.id, quantidade: 1, rateios: [{ destino: "pagamento_imediato", valorCentavos: 2000 }] }], parcelas: [{ formaPagamento: "pix", valorCentavos: 2000 }] }, f.db, agora);
    const saldos = await obterSaldos([whisky.id, energetico.id, gelo.id], f.db);
    assert.equal(saldos[whisky.id].volumeAbertoMl, 0);
    assert.equal(saldos[energetico.id].volumeAbertoMl, 0);
    assert.equal(saldos[gelo.id].unidadesFechadas, 0);
    assert.deepEqual(resultado.itens[0].ingredientes.map((item) => [item.quantidadeMl, item.quantidadeUnidades]), [[100, null], [300, null], [null, 1]]);
  } finally { await f.close(); }
});

test("replay idêntico após fechamento e edição de catálogo retorna snapshots sem movimentos novos", async () => {
  const f = await fixture();
  try {
    const primeiro = await finalizarConsumo(f.input, f.db, agora);
    assert.ok((await f.db.select().from(consumo))[0]?.resultadoFinalSnapshotJson);
    const antes = await contar(f);
    await fecharCaixa(f.caixa.id, f.db, agora);
    await f.db.update(produto).set({ preco: 999, nome: "Outro", ativo: false }).where(eq(produto.id, f.p.id));
    const replay = await finalizarConsumo({ ...f.input, confirmacoes: [] }, f.db, agora);
    assert.deepEqual(replay, primeiro);
    assert.deepEqual(await contar(f), antes);
  } finally { await f.close(); }
});

test("replay usa o comprovante congelado mesmo após renomear, receber e cobrar a comanda", async () => {
  const f = await fixture("sem_controle");
  try {
    f.input.itens[0].rateios = [{ destino: "comanda", valorCentavos: 1000, novoCliente: { nome: "Ana" } }];
    f.input.parcelas = [];
    const primeiro = await finalizarConsumo(f.input, f.db, agora);
    const conta = (await f.db.select().from(comanda))[0]!;
    await f.db.update(cliente).set({ nome: "Ana Renomeada" });
    await receberComanda({ comandaId: conta.id, idempotencyKey: "receber-depois", valorCentavos: 400, parcelas: [{ formaPagamento: "pix", valorCentavos: 400 }] }, f.db, agora);
    await f.db.insert(comandaLancamento).values({ comandaId: conta.id, tipo: "debito", valorCentavos: 200, descricao: "Cobrança posterior", origemTipo: "teste", origemId: 99, createdAt: agora });
    const replay = await finalizarConsumo(f.input, f.db, agora);
    assert.deepEqual(replay, primeiro);
    assert.deepEqual(replay.destinos, [{ tipo: "comanda", label: "Ana", valorCentavos: 1000, saldoRestanteCentavos: 1000 }]);
  } finally { await f.close(); }
});

test("falha ao persistir snapshot reverte toda a venda", async () => {
  const f = await fixture();
  try {
    const antes = await contar(f);
    await f.db.execute(sql.raw("CREATE FUNCTION falhar_snapshot_teste() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'falha snapshot'; END; $$"));
    await f.db.execute(sql.raw("CREATE TRIGGER falha_snapshot BEFORE UPDATE OF resultado_final_snapshot_json ON consumo FOR EACH ROW EXECUTE FUNCTION falhar_snapshot_teste()"));
    await assert.rejects(finalizarConsumo(f.input, f.db, agora));
    assert.deepEqual(await contar(f), antes);
  } finally {
    await f.db.execute(sql.raw("DROP TRIGGER IF EXISTS falha_snapshot ON consumo"));
    await f.db.execute(sql.raw("DROP FUNCTION IF EXISTS falhar_snapshot_teste()"));
    await f.close();
  }
});

test("snapshot JSON inválido falha explicitamente no replay", async () => {
  const f = await fixture();
  try {
    await finalizarConsumo(f.input, f.db, agora);
    await f.db.update(consumo).set({ resultadoFinalSnapshotJson: "{" });
    await assert.rejects(finalizarConsumo(f.input, f.db, agora), { code: "SNAPSHOT_RESULTADO_INVALIDO" });
  } finally { await f.close(); }
});

test("mesma chave com payload diferente ou legado sem fingerprint não é replay", async () => {
  const f = await fixture();
  try {
    await finalizarConsumo(f.input, f.db, agora);
    const antes = await contar(f);
    await assert.rejects(finalizarConsumo({ ...f.input, itens: [{ ...f.input.itens[0], quantidade: 2 }] }, f.db, agora), { code: "IDEMPOTENCY_CONFLICT" });
    await assert.rejects(finalizarConsumo({ ...f.input, parcelas: [{ formaPagamento: "cartao", tipoCartao: "debito", valorCentavos: 1000 }] }, f.db, agora), { code: "IDEMPOTENCY_CONFLICT" });
    await f.db.update(consumo).set({ requestFingerprint: null });
    await assert.rejects(finalizarConsumo(f.input, f.db, agora), { code: "IDEMPOTENCY_CONFLICT" });
    assert.deepEqual(await contar(f), antes);
  } finally { await f.close(); }
});

test("três partes em centavos fecham o valor final sem multiplicar estoque", async () => {
  const f = await fixture();
  try {
    f.input.itens[0].rateios = [{ destino: "pagamento_imediato", valorCentavos: 333 }, { destino: "comanda", valorCentavos: 333, novoCliente: { nome: "Bia" } }, { destino: "comanda", valorCentavos: 334, novoCliente: { nome: "Caio" } }];
    f.input.parcelas = [{ formaPagamento: "pix", valorCentavos: 333 }];
    const r = await finalizarConsumo(f.input, f.db, agora);
    assert.deepEqual(r.itens[0].rateios.map((p) => p.valorCentavos), [333, 333, 334]);
    assert.equal(r.movimentosFisicos.length, 1);
  } finally { await f.close(); }
});

test("abertura e negativo exigem confirmações exatas; recusa não grava nada e retry mantém chave", async () => {
  const f = await fixture("liquido");
  try {
    await f.db.update(movimentoEstoque).set({ quantidadeBase: 1 });
    const [dose] = await f.db.insert(produtoApresentacao).values({ produtoId: f.p.id, nome: "Dose", unidade: "dose", fatorBase: 1500, tipoSaldo: "volume_aberto_ml" }).returning();
    assert.ok(dose);
    f.input.itens[0].apresentacaoId = dose.id;
    const antes = await contar(f);
    let pendencias: NonNullable<FinalizarConsumoInput["confirmacoes"]> = [];
    await assert.rejects(finalizarConsumo(f.input, f.db, agora), (error: unknown) => {
      const e = error as { code: string; confirmacoes: typeof pendencias };
      assert.equal(e.code, "ABERTURA_EMBALAGEM_NECESSARIA");
      pendencias = e.confirmacoes;
      assert.deepEqual(pendencias, [{ tipo: "abrir_embalagem", produtoId: f.p.id, quantidadeEmbalagens: 1 }, { tipo: "estoque_negativo", produtoId: f.p.id, tipoSaldo: "volume_aberto_ml", deficitBase: 500 }]);
      return true;
    });
    assert.deepEqual(await contar(f), antes);
    await assert.rejects(finalizarConsumo({ ...f.input, confirmacoes: [{ tipo: "abrir_embalagem", produtoId: f.p.id, quantidadeEmbalagens: 2 }] }, f.db, agora));
    assert.deepEqual(await contar(f), antes);
    await finalizarConsumo({ ...f.input, confirmacoes: pendencias }, f.db, agora);
    assert.deepEqual((await obterSaldos([f.p.id], f.db))[f.p.id], { unidadesFechadas: 0, volumeAbertoMl: -500 });
  } finally { await f.close(); }
});

test("falha após inserir parcela reverte consumo, clientes, débitos, recebimento e estoque", async () => {
  const f = await fixture();
  try {
    f.input.itens[0].rateios = [{ destino: "pagamento_imediato", valorCentavos: 500 }, { destino: "comanda", valorCentavos: 500, novoCliente: { nome: "Ana" } }];
    f.input.parcelas = [{ formaPagamento: "pix", valorCentavos: 500 }];
    const antes = await contar(f);
    await f.db.execute(sql.raw("CREATE FUNCTION falhar_parcela_teste() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'falha forcada apos pagamento'; END; $$"));
    await f.db.execute(sql.raw("CREATE TRIGGER falha_parcela AFTER INSERT ON recebimento_parcela FOR EACH ROW EXECUTE FUNCTION falhar_parcela_teste()"));
    await assert.rejects(finalizarConsumo(f.input, f.db, agora), /falha forcada|Failed query/);
    assert.deepEqual(await contar(f), antes);
    await f.db.execute(sql.raw("DROP TRIGGER IF EXISTS falha_parcela ON recebimento_parcela"));
    await f.db.execute(sql.raw("DROP FUNCTION IF EXISTS falhar_parcela_teste()"));
    await finalizarConsumo(f.input, f.db, agora);
    assert.equal((await f.db.select().from(consumo)).length, 1);
  } finally { await f.close(); }
});

test("caixa fechado, rateio inválido, parcela inválida e inteiro inseguro não gravam", async () => {
  const f = await fixture();
  try {
    const antes = await contar(f);
    await assert.rejects(finalizarConsumo({ ...f.input, parcelas: [{ formaPagamento: "pix", valorCentavos: 999 }] }, f.db, agora));
    await assert.rejects(finalizarConsumo({ ...f.input, itens: [{ ...f.input.itens[0], rateios: [{ destino: "pagamento_imediato", valorCentavos: 999 }] }] }, f.db, agora), { code: "RATEIO_INVALIDO" });
    await assert.rejects(finalizarConsumo({ ...f.input, itens: [{ ...f.input.itens[0], quantidade: Number.MAX_SAFE_INTEGER }] }, f.db, agora));
    await fecharCaixa(f.caixa.id, f.db, agora);
    await assert.rejects(finalizarConsumo(f.input, f.db, agora), { code: "CAIXA_FECHADO" });
    assert.deepEqual(await contar(f), antes);
  } finally { await f.close(); }
});

test("preparado congela ingredientes e baixa ml uma vez independentemente do rateio", async () => {
  const f = await fixture("preparado");
  try {
    const [ingrediente] = await f.db.insert(produto).values({ nome: "Gin", preco: 60, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000 }).returning();
    assert.ok(ingrediente);
    await f.db.insert(fichaTecnicaItem).values({ produtoPreparadoId: f.p.id, ingredienteId: ingrediente.id, quantidadeMl: 50 });
    await f.db.insert(movimentoEstoque).values({ produtoId: ingrediente.id, tipoSaldo: "volume_aberto_ml", quantidadeBase: 200, tipoMovimento: "saldo_inicial" });
    const r = await finalizarConsumo(f.input, f.db, agora);
    assert.equal(r.itens[0].ingredientes[0].nomeIngrediente, "Gin");
    assert.equal(r.itens[0].ingredientes[0].quantidadeMl, 50);
    assert.equal(r.movimentosFisicos[0].tipoMovimento, "consumo_ficha");
    assert.equal((await obterSaldos([ingrediente.id], f.db))[ingrediente.id].volumeAbertoMl, 150);
  } finally { await f.close(); }
});

test("promoção vem antes do desconto proporcional, centavo restante vai ao último item", async () => {
  const f = await fixture("sem_controle");
  try {
    const [promo] = await f.db.insert(promocao).values({ nome: "Metade", tipo: "percentual", valor: 50, dataInicio: "2026-01-01", dataFim: "2026-12-31" }).returning();
    assert.ok(promo);
    await f.db.insert(promocaoProduto).values({ promocaoId: promo.id, produtoId: f.p.id });
    f.input.itens = [333, 333, 333].map((valorCentavos) => ({ produtoId: f.p.id, quantidade: 1, rateios: [{ destino: "pagamento_imediato" as const, valorCentavos }] }));
    f.input.descontoCentavos = 501;
    // 1500 após promoção - 501; descontos por item = 167, 167, 167.
    f.input.parcelas = [{ formaPagamento: "pix", valorCentavos: 999 }];
    const r = await finalizarConsumo(f.input, f.db, agora);
    assert.equal(r.totalBrutoCentavos, 3000);
    assert.equal(r.totalFinalCentavos, 999);
    assert.deepEqual(r.itens.map((i) => i.subtotalCentavos), [333, 333, 333]);
    assert.equal(r.movimentosFisicos.length, 0);
    const segundo = { ...f.input, idempotencyKey: "resto", descontoCentavos: 500, itens: [334, 334, 332].map((valorCentavos) => ({ produtoId: f.p.id, quantidade: 1, rateios: [{ destino: "pagamento_imediato" as const, valorCentavos }] })), parcelas: [{ formaPagamento: "pix" as const, valorCentavos: 1000 }] };
    assert.deepEqual((await finalizarConsumo(segundo, f.db, agora)).itens.map((i) => i.subtotalCentavos), [334, 334, 332]);
  } finally { await f.close(); }
});

test("caixa e dose têm override de preço; apresentação null usa preço base", async () => {
  const f = await fixture("liquido", 60);
  try {
    const [caixa] = await f.db.insert(produtoApresentacao).values({ produtoId: f.p.id, nome: "Caixa", unidade: "caixa", fatorBase: 6, tipoSaldo: "unidades_fechadas", precoCentavos: 30000 }).returning();
    const [dose] = await f.db.insert(produtoApresentacao).values({ produtoId: f.p.id, nome: "Dose", unidade: "dose", fatorBase: 50, tipoSaldo: "volume_aberto_ml", precoCentavos: 1200 }).returning();
    assert.ok(caixa && dose);
    await f.db.insert(movimentoEstoque).values({ produtoId: f.p.id, tipoSaldo: "volume_aberto_ml", quantidadeBase: 100, tipoMovimento: "saldo_inicial" });
    f.input.itens = [{ produtoId: f.p.id, apresentacaoId: caixa.id, quantidade: 1, rateios: [{ destino: "pagamento_imediato", valorCentavos: 30000 }] }, { produtoId: f.p.id, apresentacaoId: dose.id, quantidade: 1, rateios: [{ destino: "pagamento_imediato", valorCentavos: 1200 }] }, f.input.itens[0]];
    f.input.parcelas = [{ formaPagamento: "pix", valorCentavos: 37200 }];
    const r = await finalizarConsumo(f.input, f.db, agora);
    assert.deepEqual(r.itens.map((i) => i.precoUnitarioCentavos), [30000, 1200, 6000]);
    assert.deepEqual((await obterSaldos([f.p.id], f.db))[f.p.id], { unidadesFechadas: 3, volumeAbertoMl: 50 });
  } finally { await f.close(); }
});

test("adaptador legado aceita payload atual e devolve valores do recibo em reais", async () => {
  const f = await fixture("sem_controle");
  try {
    const input = adaptarVendaLegada({ itens: [{ produtoId: f.p.id, quantidade: 2 }], formaPagamento: "dinheiro", valorRecebido: 20, descontoValor: 1 }, "legado");
    const r = await finalizarConsumo(input, f.db, agora);
    assert.equal(r.total, 20);
    assert.equal(r.totalFinal, 19);
    assert.equal(r.descontoValor, 1);
    assert.equal(r.valorRecebido, 20);
    assert.equal(r.troco, 1);
    assert.equal(r.itens[0].nomeProduto, "Produto");
    assert.equal(r.itens[0].subtotal, 19);
    assert.equal(r.recebimento?.totalCentavos, 1900);
    assert.equal(r.itens[0].rateios[0].valorCentavos, 1900);
  } finally { await f.close(); }
});

test("preço opcional de apresentação rejeita zero, fração e overflow e aceita fallback", () => {
  for (const precoCentavos of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => validarCadastroEstoque({ tipoEstoque: "unidade", conteudoEmbalagemMl: null, volumeDoseMl: null, apresentacoes: [{ nome: "Caixa", unidade: "caixa", fatorBase: 12, ativo: true, precoCentavos }] }), /preço/i);
  assert.doesNotThrow(() => validarCadastroEstoque({ tipoEstoque: "unidade", conteudoEmbalagemMl: null, volumeDoseMl: null, apresentacoes: [{ nome: "Caixa", unidade: "caixa", fatorBase: 12, ativo: true, precoCentavos: null }] }));
});

test("desconto total legado mantém comprovante sem gerar recebimento ou parcela fictícia", async () => {
  const f = await fixture("sem_controle");
  try {
    const input = adaptarVendaLegada({ itens: [{ produtoId: f.p.id, quantidade: 1 }], formaPagamento: "dinheiro", valorRecebido: 10, descontoPercentual: 100 }, "gratis");
    const r = await finalizarConsumo(input, f.db, agora);
    assert.equal(r.totalFinal, 0);
    assert.equal(r.formaPagamento, "dinheiro");
    assert.equal(r.valorRecebido, 10);
    assert.equal(r.troco, 10);
    assert.equal(r.recebimento, null);
    assert.deepEqual(r.parcelas, []);
    assert.deepEqual(await finalizarConsumo(input, f.db, agora), r);
  } finally { await f.close(); }
});

test("adaptador legado recusa payload híbrido para não descartar rateio ou parcelas", () => {
  const base = { itens: [{ produtoId: 1, quantidade: 1 }], formaPagamento: "pix" };
  assert.throws(() => adaptarVendaLegada({ ...base, parcelas: [{ formaPagamento: "pix", valorCentavos: 100 }] }, "hibrido"), /legado/i);
  assert.throws(() => adaptarVendaLegada({ ...base, itens: [{ ...base.itens[0], rateios: [{ destino: "comanda", comandaId: 1, valorCentavos: 100 }] }] }, "hibrido"));
});

test("vários itens para o mesmo novo cliente reutilizam sua comanda; tudo a prazo não recebe", async () => {
  const f = await fixture("sem_controle");
  try {
    const cotacao = await cotarConsumo({ itens: [1, 1].map((quantidade) => ({ produtoId: f.p.id, quantidade })) }, f.db, agora);
    f.input.versaoRateio = 2; f.input.cotacaoFingerprint = cotacao.fingerprint;
    f.input.itens = [1, 1].map((quantidade) => ({ produtoId: f.p.id, quantidade, rateios: [{ destino: "comanda", valorCentavos: 1000, novoCliente: { nome: " Ana " }, referenciaNovoCliente: "cliente-ana-1" }] }));
    f.input.parcelas = [];
    const r = await finalizarConsumo(f.input, f.db, agora);
    assert.equal(r.recebimento, null);
    assert.equal((await f.db.select().from(comanda)).length, 1);
    assert.equal((await f.db.select().from(cliente)).length, 1);
    assert.equal((await f.db.select().from(comanda))[0]?.total, 20);
    assert.equal((await f.db.select().from(comandaLancamento)).length, 2);
    const conta = (await f.db.select().from(comanda))[0]!;
    await finalizarConsumo({ idempotencyKey: "existente", itens: [{ produtoId: f.p.id, quantidade: 1, rateios: [{ destino: "comanda", comandaId: conta.id, valorCentavos: 1000 }] }], parcelas: [] }, f.db, agora);
    assert.equal((await f.db.select().from(comanda))[0]?.total, 30);
    assert.equal((await f.db.select().from(comandaLancamento)).length, 3);
  } finally { await f.close(); }
});

test("homônimos com referências opacas distintas nunca são mesclados", async () => {
  const f = await fixture("sem_controle");
  try {
    const itensBase = [1, 1].map((quantidade) => ({ produtoId: f.p.id, quantidade }));
    const cotacao = await cotarConsumo({ itens: itensBase }, f.db, agora);
    const resultado = await finalizarConsumo({ idempotencyKey: "homonimos", versaoRateio: 2, cotacaoFingerprint: cotacao.fingerprint, itens: itensBase.map((item, indice) => ({ ...item, rateios: [{ destino: "comanda", valorCentavos: 1000, novoCliente: { nome: "João" }, referenciaNovoCliente: `pessoa-${indice}-unica` }] })), parcelas: [] }, f.db, agora);
    assert.equal((await f.db.select().from(cliente)).length, 2);
    assert.equal((await f.db.select().from(comanda)).length, 2);
    assert.equal(resultado.destinos.length, 2); assert.ok(resultado.destinos.every((destino) => destino.label === "João" && destino.saldoRestanteCentavos === 1000));
  } finally { await f.close(); }
});

test("cotação alterada retorna nova cotação sem escrita e muda o fingerprint de replay", async () => {
  const f = await fixture("sem_controle");
  try {
    const antesCotacao = await contar(f);
    const cotacao = await cotarConsumo({ itens: [{ produtoId: f.p.id, quantidade: 1 }] }, f.db, agora);
    assert.deepEqual(await contar(f), antesCotacao);
    await f.db.update(produto).set({ preco: 12 }).where(eq(produto.id, f.p.id));
    const input = { idempotencyKey: "quote-stale", versaoRateio: 2 as const, cotacaoFingerprint: cotacao.fingerprint, itens: [{ produtoId: f.p.id, quantidade: 1, rateios: [{ destino: "pagamento_imediato" as const, valorCentavos: 1000 }] }], parcelas: [{ formaPagamento: "pix" as const, valorCentavos: 1000 }] };
    await assert.rejects(finalizarConsumo(input, f.db, agora), (error: unknown) => { assert.equal((error as { code: string }).code, "COTACAO_ALTERADA"); assert.equal((error as { cotacao?: { totalFinalCentavos: number } }).cotacao?.totalFinalCentavos, 1200); return true; });
    assert.equal((await f.db.select().from(consumo)).length, 0);
    const atual = await cotarConsumo({ itens: [{ produtoId: f.p.id, quantidade: 1 }] }, f.db, agora);
    const atualizado = { ...input, cotacaoFingerprint: atual.fingerprint, itens: [{ ...input.itens[0], rateios: [{ destino: "pagamento_imediato" as const, valorCentavos: 1200 }] }], parcelas: [{ formaPagamento: "pix" as const, valorCentavos: 1200 }] };
    await finalizarConsumo(atualizado, f.db, agora);
    await assert.rejects(finalizarConsumo(input, f.db, agora), (error: unknown) => { assert.equal((error as { code: string }).code, "IDEMPOTENCY_CONFLICT"); return true; });
  } finally { await f.close(); }
});

test("confirmação de déficit antigo não autoriza novo déficit maior", async () => {
  const f = await fixture();
  try {
    await f.db.update(movimentoEstoque).set({ quantidadeBase: -1 });
    const antes = await contar(f);
    await assert.rejects(finalizarConsumo({ ...f.input, confirmacoes: [{ tipo: "estoque_negativo", produtoId: f.p.id, tipoSaldo: "unidades_fechadas", deficitBase: 1 }] }, f.db, agora), (error: unknown) => {
      assert.deepEqual((error as { confirmacoes: unknown }).confirmacoes, [{ tipo: "estoque_negativo", produtoId: f.p.id, tipoSaldo: "unidades_fechadas", deficitBase: 2 }]);
      return true;
    });
    assert.deepEqual(await contar(f), antes);
  } finally { await f.close(); }
});

test("unidades vendidas são reservadas antes da abertura para doses do mesmo produto", async () => {
  const f = await fixture("liquido");
  try {
    await f.db.update(movimentoEstoque).set({ quantidadeBase: 1 });
    const [dose] = await f.db.insert(produtoApresentacao).values({ produtoId: f.p.id, nome: "Dose", unidade: "dose", fatorBase: 50, tipoSaldo: "volume_aberto_ml", precoCentavos: 500 }).returning();
    assert.ok(dose);
    f.input.itens.push({ produtoId: f.p.id, apresentacaoId: dose.id, quantidade: 1, rateios: [{ destino: "pagamento_imediato", valorCentavos: 500 }] });
    f.input.parcelas = [{ formaPagamento: "pix", valorCentavos: 1500 }];
    await assert.rejects(finalizarConsumo(f.input, f.db, agora), (error: unknown) => {
      assert.deepEqual((error as { confirmacoes: unknown }).confirmacoes, [{ tipo: "estoque_negativo", produtoId: f.p.id, tipoSaldo: "volume_aberto_ml", deficitBase: 50 }]);
      return true;
    });
    await finalizarConsumo({ ...f.input, confirmacoes: [{ tipo: "estoque_negativo", produtoId: f.p.id, tipoSaldo: "volume_aberto_ml", deficitBase: 50 }] }, f.db, agora);
    assert.equal((await f.db.select().from(movimentoEstoque).where(eq(movimentoEstoque.tipoMovimento, "abertura_embalagem"))).length, 0);
  } finally { await f.close(); }
});
