import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createTestDb } from "../../test/create-test-db";
import { cliente, comanda, comandaLancamento, consumo, consumoItem, consumoItemIngrediente, fichaTecnicaItem, movimentoEstoque, produto, produtoApresentacao, promocao, promocaoProduto, rateio, recebimento, recebimentoParcela, venda, vendaItem } from "../../db/schema";
import { abrirCaixa, fecharCaixa, obterTotaisCaixa } from "./cash-register-service";
import { obterSaldos } from "./inventory-service";
import { receberComanda } from "./command-service";
import { finalizarConsumo, adaptarVendaLegada, cotarConsumo, type FinalizarConsumoInput } from "./sales-service";
import { validarCadastroEstoque } from "./catalog-validation";

const agora = new Date("2026-10-02T15:00:00Z");
function fixture(tipoEstoque: "sem_controle" | "unidade" | "liquido" | "preparado" = "unidade", preco = 10) {
  const f = createTestDb();
  const caixa = abrirCaixa(0, f.db, agora);
  const p = f.db.insert(produto).values({ nome: "Produto", preco, tipoEstoque, conteudoEmbalagemMl: tipoEstoque === "liquido" ? 1000 : null }).returning().get();
  const a = f.db.insert(produtoApresentacao).values({ produtoId: p.id, nome: "Unidade", unidade: "unidade", fatorBase: 1, tipoSaldo: "unidades_fechadas" }).returning().get();
  if (tipoEstoque === "unidade" || tipoEstoque === "liquido") f.db.insert(movimentoEstoque).values({ produtoId: p.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 10, tipoMovimento: "saldo_inicial" }).run();
  const input: FinalizarConsumoInput = { idempotencyKey: "pedido", itens: [{ produtoId: p.id, apresentacaoId: a.id, quantidade: 1, rateios: [{ destino: "pagamento_imediato", valorCentavos: Math.round(preco * 100) }] }], parcelas: [{ formaPagamento: "pix", valorCentavos: Math.round(preco * 100) }] };
  return { ...f, caixa, p, a, input };
}
function contar(f: ReturnType<typeof createTestDb>) {
  return [consumo, consumoItem, consumoItemIngrediente, cliente, comanda, comandaLancamento, rateio, recebimento, recebimentoParcela, movimentoEstoque].map((t) => f.db.select().from(t).all().length);
}

test("um consumo físico pode ser metade recebido e metade debitado em nova comanda", async () => {
  const f = fixture();
  try {
    f.input.itens[0].rateios = [{ destino: "pagamento_imediato", valorCentavos: 500 }, { destino: "comanda", valorCentavos: 500, novoCliente: { nome: "Ana" } }];
    f.input.parcelas = [{ formaPagamento: "dinheiro", valorCentavos: 300 }, { formaPagamento: "pix", valorCentavos: 200 }];
    f.input.valorRecebidoDinheiroCentavos = 1000;
    const r = await finalizarConsumo(f.input, f.db, agora);
    assert.equal(r.movimentosFisicos.filter((m) => m.origemTipo === "consumo").length, 1);
    assert.equal(f.db.select().from(comandaLancamento).get()?.valorCentavos, 500);
    assert.equal(f.db.select().from(comanda).get()?.total, 5);
    assert.equal(f.db.select().from(cliente).get()?.nome, "Ana");
    assert.equal(r.recebimento?.totalCentavos, 500);
    assert.equal(r.recebimento?.trocoCentavos, 700);
    assert.equal(f.db.select().from(venda).all().length, 0);
    assert.equal(f.db.select().from(vendaItem).all().length, 0);
    assert.equal(obterTotaisCaixa(f.caixa, f.db).totalDinheiroCentavos, 300);
    assert.equal(obterSaldos([f.p.id], f.db)[f.p.id].unidadesFechadas, 9);
  } finally { f.close(); }
});

test("replay idêntico após fechamento e edição de catálogo retorna snapshots sem movimentos novos", async () => {
  const f = fixture();
  try {
    const primeiro = await finalizarConsumo(f.input, f.db, agora);
    assert.ok(f.db.select().from(consumo).get()?.resultadoFinalSnapshotJson);
    const antes = contar(f);
    fecharCaixa(f.caixa.id, 0, undefined, f.db, agora);
    f.db.update(produto).set({ preco: 999, nome: "Outro", ativo: false }).where(eq(produto.id, f.p.id)).run();
    const replay = await finalizarConsumo({ ...f.input, confirmacoes: [] }, f.db, agora);
    assert.deepEqual(replay, primeiro);
    assert.deepEqual(contar(f), antes);
  } finally { f.close(); }
});

test("replay usa o comprovante congelado mesmo após renomear, receber e cobrar a comanda", async () => {
  const f = fixture("sem_controle");
  try {
    f.input.itens[0].rateios = [{ destino: "comanda", valorCentavos: 1000, novoCliente: { nome: "Ana" } }];
    f.input.parcelas = [];
    const primeiro = await finalizarConsumo(f.input, f.db, agora);
    const conta = f.db.select().from(comanda).get()!;
    f.db.update(cliente).set({ nome: "Ana Renomeada" }).run();
    receberComanda({ comandaId: conta.id, idempotencyKey: "receber-depois", valorCentavos: 400, parcelas: [{ formaPagamento: "pix", valorCentavos: 400 }] }, f.db, agora);
    f.db.insert(comandaLancamento).values({ comandaId: conta.id, tipo: "debito", valorCentavos: 200, descricao: "Cobrança posterior", origemTipo: "teste", origemId: 99, createdAt: agora }).run();
    const replay = await finalizarConsumo(f.input, f.db, agora);
    assert.deepEqual(replay, primeiro);
    assert.deepEqual(replay.destinos, [{ tipo: "comanda", label: "Ana", valorCentavos: 1000, saldoRestanteCentavos: 1000 }]);
  } finally { f.close(); }
});

test("falha ao persistir snapshot reverte toda a venda", async () => {
  const f = fixture();
  try {
    const antes = contar(f);
    f.sqlite.exec("CREATE TRIGGER falha_snapshot BEFORE UPDATE OF resultado_final_snapshot_json ON consumo BEGIN SELECT RAISE(ABORT, 'falha snapshot'); END;");
    await assert.rejects(finalizarConsumo(f.input, f.db, agora));
    assert.deepEqual(contar(f), antes);
  } finally { f.close(); }
});

test("snapshot JSON inválido falha explicitamente no replay", async () => {
  const f = fixture();
  try {
    await finalizarConsumo(f.input, f.db, agora);
    f.db.update(consumo).set({ resultadoFinalSnapshotJson: "{" }).run();
    await assert.rejects(finalizarConsumo(f.input, f.db, agora), { code: "SNAPSHOT_RESULTADO_INVALIDO" });
  } finally { f.close(); }
});

test("mesma chave com payload diferente ou legado sem fingerprint não é replay", async () => {
  const f = fixture();
  try {
    await finalizarConsumo(f.input, f.db, agora);
    const antes = contar(f);
    await assert.rejects(finalizarConsumo({ ...f.input, itens: [{ ...f.input.itens[0], quantidade: 2 }] }, f.db, agora), { code: "IDEMPOTENCY_CONFLICT" });
    await assert.rejects(finalizarConsumo({ ...f.input, parcelas: [{ formaPagamento: "cartao", valorCentavos: 1000 }] }, f.db, agora), { code: "IDEMPOTENCY_CONFLICT" });
    f.db.update(consumo).set({ requestFingerprint: null }).run();
    await assert.rejects(finalizarConsumo(f.input, f.db, agora), { code: "IDEMPOTENCY_CONFLICT" });
    assert.deepEqual(contar(f), antes);
  } finally { f.close(); }
});

test("três partes em centavos fecham o valor final sem multiplicar estoque", async () => {
  const f = fixture();
  try {
    f.input.itens[0].rateios = [{ destino: "pagamento_imediato", valorCentavos: 333 }, { destino: "comanda", valorCentavos: 333, novoCliente: { nome: "Bia" } }, { destino: "comanda", valorCentavos: 334, novoCliente: { nome: "Caio" } }];
    f.input.parcelas = [{ formaPagamento: "pix", valorCentavos: 333 }];
    const r = await finalizarConsumo(f.input, f.db, agora);
    assert.deepEqual(r.itens[0].rateios.map((p) => p.valorCentavos), [333, 333, 334]);
    assert.equal(r.movimentosFisicos.length, 1);
  } finally { f.close(); }
});

test("abertura e negativo exigem confirmações exatas; recusa não grava nada e retry mantém chave", async () => {
  const f = fixture("liquido");
  try {
    f.db.update(movimentoEstoque).set({ quantidadeBase: 1 }).run();
    const dose = f.db.insert(produtoApresentacao).values({ produtoId: f.p.id, nome: "Dose", unidade: "dose", fatorBase: 1500, tipoSaldo: "volume_aberto_ml" }).returning().get();
    f.input.itens[0].apresentacaoId = dose.id;
    const antes = contar(f);
    let pendencias: NonNullable<FinalizarConsumoInput["confirmacoes"]> = [];
    await assert.rejects(finalizarConsumo(f.input, f.db, agora), (error: unknown) => {
      const e = error as { code: string; confirmacoes: typeof pendencias };
      assert.equal(e.code, "ABERTURA_EMBALAGEM_NECESSARIA");
      pendencias = e.confirmacoes;
      assert.deepEqual(pendencias, [{ tipo: "abrir_embalagem", produtoId: f.p.id, quantidadeEmbalagens: 1 }, { tipo: "estoque_negativo", produtoId: f.p.id, tipoSaldo: "volume_aberto_ml", deficitBase: 500 }]);
      return true;
    });
    assert.deepEqual(contar(f), antes);
    await assert.rejects(finalizarConsumo({ ...f.input, confirmacoes: [{ tipo: "abrir_embalagem", produtoId: f.p.id, quantidadeEmbalagens: 2 }] }, f.db, agora));
    assert.deepEqual(contar(f), antes);
    await finalizarConsumo({ ...f.input, confirmacoes: pendencias }, f.db, agora);
    assert.deepEqual(obterSaldos([f.p.id], f.db)[f.p.id], { unidadesFechadas: 0, volumeAbertoMl: -500 });
  } finally { f.close(); }
});

test("falha após inserir parcela reverte consumo, clientes, débitos, recebimento e estoque", async () => {
  const f = fixture();
  try {
    f.input.itens[0].rateios = [{ destino: "pagamento_imediato", valorCentavos: 500 }, { destino: "comanda", valorCentavos: 500, novoCliente: { nome: "Ana" } }];
    f.input.parcelas = [{ formaPagamento: "pix", valorCentavos: 500 }];
    const antes = contar(f);
    f.sqlite.exec("CREATE TRIGGER falha_parcela AFTER INSERT ON recebimento_parcela BEGIN SELECT RAISE(ABORT, 'falha forcada apos pagamento'); END;");
    await assert.rejects(finalizarConsumo(f.input, f.db, agora), /falha forcada/);
    assert.deepEqual(contar(f), antes);
    f.sqlite.exec("DROP TRIGGER falha_parcela");
    await finalizarConsumo(f.input, f.db, agora);
    assert.equal(f.db.select().from(consumo).all().length, 1);
  } finally { f.close(); }
});

test("caixa fechado, rateio inválido, parcela inválida e inteiro inseguro não gravam", async () => {
  const f = fixture();
  try {
    const antes = contar(f);
    await assert.rejects(finalizarConsumo({ ...f.input, parcelas: [{ formaPagamento: "pix", valorCentavos: 999 }] }, f.db, agora));
    await assert.rejects(finalizarConsumo({ ...f.input, itens: [{ ...f.input.itens[0], rateios: [{ destino: "pagamento_imediato", valorCentavos: 999 }] }] }, f.db, agora), { code: "RATEIO_INVALIDO" });
    await assert.rejects(finalizarConsumo({ ...f.input, itens: [{ ...f.input.itens[0], quantidade: Number.MAX_SAFE_INTEGER }] }, f.db, agora));
    fecharCaixa(f.caixa.id, 0, undefined, f.db, agora);
    await assert.rejects(finalizarConsumo(f.input, f.db, agora), { code: "CAIXA_FECHADO" });
    assert.deepEqual(contar(f), antes);
  } finally { f.close(); }
});

test("preparado congela ingredientes e baixa ml uma vez independentemente do rateio", async () => {
  const f = fixture("preparado");
  try {
    const ingrediente = f.db.insert(produto).values({ nome: "Gin", preco: 60, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000 }).returning().get();
    f.db.insert(fichaTecnicaItem).values({ produtoPreparadoId: f.p.id, ingredienteId: ingrediente.id, quantidadeMl: 50 }).run();
    f.db.insert(movimentoEstoque).values({ produtoId: ingrediente.id, tipoSaldo: "volume_aberto_ml", quantidadeBase: 200, tipoMovimento: "saldo_inicial" }).run();
    const r = await finalizarConsumo(f.input, f.db, agora);
    assert.equal(r.itens[0].ingredientes[0].nomeIngrediente, "Gin");
    assert.equal(r.itens[0].ingredientes[0].quantidadeMl, 50);
    assert.equal(r.movimentosFisicos[0].tipoMovimento, "consumo_ficha");
    assert.equal(obterSaldos([ingrediente.id], f.db)[ingrediente.id].volumeAbertoMl, 150);
  } finally { f.close(); }
});

test("promoção vem antes do desconto proporcional, centavo restante vai ao último item", async () => {
  const f = fixture("sem_controle");
  try {
    const promo = f.db.insert(promocao).values({ nome: "Metade", tipo: "percentual", valor: 50, dataInicio: "2026-01-01", dataFim: "2026-12-31" }).returning().get();
    f.db.insert(promocaoProduto).values({ promocaoId: promo.id, produtoId: f.p.id }).run();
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
  } finally { f.close(); }
});

test("caixa e dose têm override de preço; apresentação null usa preço base", async () => {
  const f = fixture("liquido", 60);
  try {
    const caixa = f.db.insert(produtoApresentacao).values({ produtoId: f.p.id, nome: "Caixa", unidade: "caixa", fatorBase: 6, tipoSaldo: "unidades_fechadas", precoCentavos: 30000 }).returning().get();
    const dose = f.db.insert(produtoApresentacao).values({ produtoId: f.p.id, nome: "Dose", unidade: "dose", fatorBase: 50, tipoSaldo: "volume_aberto_ml", precoCentavos: 1200 }).returning().get();
    f.db.insert(movimentoEstoque).values({ produtoId: f.p.id, tipoSaldo: "volume_aberto_ml", quantidadeBase: 100, tipoMovimento: "saldo_inicial" }).run();
    f.input.itens = [{ produtoId: f.p.id, apresentacaoId: caixa.id, quantidade: 1, rateios: [{ destino: "pagamento_imediato", valorCentavos: 30000 }] }, { produtoId: f.p.id, apresentacaoId: dose.id, quantidade: 1, rateios: [{ destino: "pagamento_imediato", valorCentavos: 1200 }] }, f.input.itens[0]];
    f.input.parcelas = [{ formaPagamento: "pix", valorCentavos: 37200 }];
    const r = await finalizarConsumo(f.input, f.db, agora);
    assert.deepEqual(r.itens.map((i) => i.precoUnitarioCentavos), [30000, 1200, 6000]);
    assert.deepEqual(obterSaldos([f.p.id], f.db)[f.p.id], { unidadesFechadas: 3, volumeAbertoMl: 50 });
  } finally { f.close(); }
});

test("adaptador legado aceita payload atual e devolve valores do recibo em reais", async () => {
  const f = fixture("sem_controle");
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
  } finally { f.close(); }
});

test("preço opcional de apresentação rejeita zero, fração e overflow e aceita fallback", () => {
  for (const precoCentavos of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => validarCadastroEstoque({ tipoEstoque: "unidade", conteudoEmbalagemMl: null, volumeDoseMl: null, apresentacoes: [{ nome: "Caixa", unidade: "caixa", fatorBase: 12, ativo: true, precoCentavos }] }), /preço/i);
  assert.doesNotThrow(() => validarCadastroEstoque({ tipoEstoque: "unidade", conteudoEmbalagemMl: null, volumeDoseMl: null, apresentacoes: [{ nome: "Caixa", unidade: "caixa", fatorBase: 12, ativo: true, precoCentavos: null }] }));
});

test("desconto total legado mantém comprovante sem gerar recebimento ou parcela fictícia", async () => {
  const f = fixture("sem_controle");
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
  } finally { f.close(); }
});

test("adaptador legado recusa payload híbrido para não descartar rateio ou parcelas", () => {
  const base = { itens: [{ produtoId: 1, quantidade: 1 }], formaPagamento: "pix" };
  assert.throws(() => adaptarVendaLegada({ ...base, parcelas: [{ formaPagamento: "pix", valorCentavos: 100 }] }, "hibrido"), /legado/i);
  assert.throws(() => adaptarVendaLegada({ ...base, itens: [{ ...base.itens[0], rateios: [{ destino: "comanda", comandaId: 1, valorCentavos: 100 }] }] }, "hibrido"));
});

test("vários itens para o mesmo novo cliente reutilizam sua comanda; tudo a prazo não recebe", async () => {
  const f = fixture("sem_controle");
  try {
    const cotacao = cotarConsumo({ itens: [1, 1].map((quantidade) => ({ produtoId: f.p.id, quantidade })) }, f.db, agora);
    f.input.versaoRateio = 2; f.input.cotacaoFingerprint = cotacao.fingerprint;
    f.input.itens = [1, 1].map((quantidade) => ({ produtoId: f.p.id, quantidade, rateios: [{ destino: "comanda", valorCentavos: 1000, novoCliente: { nome: " Ana " }, referenciaNovoCliente: "cliente-ana-1" }] }));
    f.input.parcelas = [];
    const r = await finalizarConsumo(f.input, f.db, agora);
    assert.equal(r.recebimento, null);
    assert.equal(f.db.select().from(comanda).all().length, 1);
    assert.equal(f.db.select().from(cliente).all().length, 1);
    assert.equal(f.db.select().from(comanda).get()?.total, 20);
    assert.equal(f.db.select().from(comandaLancamento).all().length, 2);
    const conta = f.db.select().from(comanda).get()!;
    await finalizarConsumo({ idempotencyKey: "existente", itens: [{ produtoId: f.p.id, quantidade: 1, rateios: [{ destino: "comanda", comandaId: conta.id, valorCentavos: 1000 }] }], parcelas: [] }, f.db, agora);
    assert.equal(f.db.select().from(comanda).get()?.total, 30);
    assert.equal(f.db.select().from(comandaLancamento).all().length, 3);
  } finally { f.close(); }
});

test("homônimos com referências opacas distintas nunca são mesclados", async () => {
  const f = fixture("sem_controle");
  try {
    const itensBase = [1, 1].map((quantidade) => ({ produtoId: f.p.id, quantidade }));
    const cotacao = cotarConsumo({ itens: itensBase }, f.db, agora);
    const resultado = await finalizarConsumo({ idempotencyKey: "homonimos", versaoRateio: 2, cotacaoFingerprint: cotacao.fingerprint, itens: itensBase.map((item, indice) => ({ ...item, rateios: [{ destino: "comanda", valorCentavos: 1000, novoCliente: { nome: "João" }, referenciaNovoCliente: `pessoa-${indice}-unica` }] })), parcelas: [] }, f.db, agora);
    assert.equal(f.db.select().from(cliente).all().length, 2);
    assert.equal(f.db.select().from(comanda).all().length, 2);
    assert.equal(resultado.destinos.length, 2); assert.ok(resultado.destinos.every((destino) => destino.label === "João" && destino.saldoRestanteCentavos === 1000));
  } finally { f.close(); }
});

test("cotação alterada retorna nova cotação sem escrita e muda o fingerprint de replay", async () => {
  const f = fixture("sem_controle");
  try {
    const antesCotacao = contar(f);
    const cotacao = cotarConsumo({ itens: [{ produtoId: f.p.id, quantidade: 1 }] }, f.db, agora);
    assert.deepEqual(contar(f), antesCotacao);
    f.db.update(produto).set({ preco: 12 }).where(eq(produto.id, f.p.id)).run();
    const input = { idempotencyKey: "quote-stale", versaoRateio: 2 as const, cotacaoFingerprint: cotacao.fingerprint, itens: [{ produtoId: f.p.id, quantidade: 1, rateios: [{ destino: "pagamento_imediato" as const, valorCentavos: 1000 }] }], parcelas: [{ formaPagamento: "pix" as const, valorCentavos: 1000 }] };
    await assert.rejects(finalizarConsumo(input, f.db, agora), (error: unknown) => { assert.equal((error as { code: string }).code, "COTACAO_ALTERADA"); assert.equal((error as { cotacao?: { totalFinalCentavos: number } }).cotacao?.totalFinalCentavos, 1200); return true; });
    assert.equal(f.db.select().from(consumo).all().length, 0);
    const atual = cotarConsumo({ itens: [{ produtoId: f.p.id, quantidade: 1 }] }, f.db, agora);
    const atualizado = { ...input, cotacaoFingerprint: atual.fingerprint, itens: [{ ...input.itens[0], rateios: [{ destino: "pagamento_imediato" as const, valorCentavos: 1200 }] }], parcelas: [{ formaPagamento: "pix" as const, valorCentavos: 1200 }] };
    await finalizarConsumo(atualizado, f.db, agora);
    await assert.rejects(finalizarConsumo(input, f.db, agora), (error: unknown) => { assert.equal((error as { code: string }).code, "IDEMPOTENCY_CONFLICT"); return true; });
  } finally { f.close(); }
});

test("confirmação de déficit antigo não autoriza novo déficit maior", async () => {
  const f = fixture();
  try {
    f.db.update(movimentoEstoque).set({ quantidadeBase: -1 }).run();
    const antes = contar(f);
    await assert.rejects(finalizarConsumo({ ...f.input, confirmacoes: [{ tipo: "estoque_negativo", produtoId: f.p.id, tipoSaldo: "unidades_fechadas", deficitBase: 1 }] }, f.db, agora), (error: unknown) => {
      assert.deepEqual((error as { confirmacoes: unknown }).confirmacoes, [{ tipo: "estoque_negativo", produtoId: f.p.id, tipoSaldo: "unidades_fechadas", deficitBase: 2 }]);
      return true;
    });
    assert.deepEqual(contar(f), antes);
  } finally { f.close(); }
});

test("unidades vendidas são reservadas antes da abertura para doses do mesmo produto", async () => {
  const f = fixture("liquido");
  try {
    f.db.update(movimentoEstoque).set({ quantidadeBase: 1 }).run();
    const dose = f.db.insert(produtoApresentacao).values({ produtoId: f.p.id, nome: "Dose", unidade: "dose", fatorBase: 50, tipoSaldo: "volume_aberto_ml", precoCentavos: 500 }).returning().get();
    f.input.itens.push({ produtoId: f.p.id, apresentacaoId: dose.id, quantidade: 1, rateios: [{ destino: "pagamento_imediato", valorCentavos: 500 }] });
    f.input.parcelas = [{ formaPagamento: "pix", valorCentavos: 1500 }];
    await assert.rejects(finalizarConsumo(f.input, f.db, agora), (error: unknown) => {
      assert.deepEqual((error as { confirmacoes: unknown }).confirmacoes, [{ tipo: "estoque_negativo", produtoId: f.p.id, tipoSaldo: "volume_aberto_ml", deficitBase: 50 }]);
      return true;
    });
    await finalizarConsumo({ ...f.input, confirmacoes: [{ tipo: "estoque_negativo", produtoId: f.p.id, tipoSaldo: "volume_aberto_ml", deficitBase: 50 }] }, f.db, agora);
    assert.equal(f.db.select().from(movimentoEstoque).where(eq(movimentoEstoque.tipoMovimento, "abertura_embalagem")).all().length, 0);
  } finally { f.close(); }
});
