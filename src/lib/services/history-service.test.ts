import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createTestDb } from "../../test/create-test-db";
import { caixaSessao, cliente, comanda, comandaLancamento, consumo, consumoItem, produto, rateio, recebimento, recebimentoParcela, venda, vendaItem } from "../../db/schema.postgres";
import { calcularSaldosDebitos, listarHistorico, ordenarEFiltrarHistorico, somarCentavosHistorico, type RegistroHistorico } from "./history-service";

function registro(parcial: Partial<RegistroHistorico> & Pick<RegistroHistorico, "historicoId" | "origem" | "createdAt" | "totalCentavos">): RegistroHistorico {
  return { tipo: "venda", statusHistorico: "confirmado", id: 1, total: parcial.totalCentavos / 100, descontoValor: null, descontoPercentual: null, totalFinal: parcial.totalCentavos / 100, formaPagamento: null, formaPagamentoLabel: "Não informado", valorRecebido: null, troco: null, itens: [], ...parcial };
}

test("mescla legado e novo uma vez com ordem estável", () => {
  const resultado = ordenarEFiltrarHistorico([
    registro({ historicoId: "legado:venda:1", origem: "legado", createdAt: "2026-10-03T12:00:00.000Z", totalCentavos: 2500 }),
    registro({ historicoId: "novo:recebimento:1", origem: "novo", createdAt: "2026-10-03T13:00:00.000Z", totalCentavos: 1800 }),
  ]);
  assert.deepEqual(resultado.map((item) => item.historicoId), ["novo:recebimento:1", "legado:venda:1"]);
  assert.equal(resultado.find((item) => item.origem === "legado")?.totalCentavos, 2500);
  assert.equal(resultado.find((item) => item.origem === "novo")?.totalCentavos, 1800);
});

test("filtra as duas origens por data, status e pagamento", () => {
  const base = [
    registro({ historicoId: "legado:venda:1", origem: "legado", createdAt: "2026-10-02T15:00:00.000Z", totalCentavos: 1000, formaPagamento: "pix", formaPagamentoLabel: "PIX" }),
    registro({ historicoId: "novo:recebimento:2", origem: "novo", createdAt: "2026-10-03T15:00:00.000Z", totalCentavos: 900, formaPagamento: "pix", formaPagamentoLabel: "PIX" }),
    registro({ historicoId: "novo:debito:3", origem: "novo", createdAt: "2026-10-03T16:00:00.000Z", totalCentavos: 500, tipo: "debito_comanda", statusHistorico: "pendente" }),
  ];
  assert.deepEqual(ordenarEFiltrarHistorico(base, { dataInicio: "2026-10-03", formaPagamento: "pix" }).map((item) => item.historicoId), ["novo:recebimento:2"]);
  assert.deepEqual(ordenarEFiltrarHistorico(base, { status: "pendente" }).map((item) => item.historicoId), ["novo:debito:3"]);
  assert.deepEqual(ordenarEFiltrarHistorico(base, { formaPagamento: "nao_informado" }).map((item) => item.historicoId), []);
});

test("busca cliente, comanda e produto nas duas origens", () => {
  const base = [
    registro({ historicoId: "legado:venda:1", origem: "legado", createdAt: "2026-10-02T15:00:00.000Z", totalCentavos: 1000, itens: [{ id: 1, vendaId: 1, produtoId: 1, nomeProduto: "Cerveja Pilsen", quantidade: 1, precoUnitario: 10, subtotal: 10 }] }),
    registro({ historicoId: "novo:recebimento:2", origem: "novo", createdAt: "2026-10-03T15:00:00.000Z", totalCentavos: 900, clienteLabel: "Bruno Demo", comandaLabel: "Mesa 4" }),
  ];
  assert.deepEqual(ordenarEFiltrarHistorico(base, { busca: "cerveja" }).map((item) => item.historicoId), ["legado:venda:1"]);
  assert.deepEqual(ordenarEFiltrarHistorico(base, { busca: "bruno" }).map((item) => item.historicoId), ["novo:recebimento:2"]);
});

test("mantém recebimento na data própria, estorno visível e empate determinístico", () => {
  const base = [
    registro({ historicoId: "novo:recebimento:9", origem: "novo", createdAt: "2026-10-03T18:00:00.000Z", totalCentavos: 1000, tipo: "recebimento_comanda", statusHistorico: "estornado" }),
    registro({ historicoId: "novo:debito:8", origem: "novo", createdAt: "2026-10-01T18:00:00.000Z", totalCentavos: 1000, tipo: "debito_comanda", statusHistorico: "pendente" }),
    registro({ historicoId: "legado:venda:7", origem: "legado", createdAt: "2026-10-03T18:00:00.000Z", totalCentavos: 700 }),
  ];
  const resultado = ordenarEFiltrarHistorico(base);
  assert.equal(resultado[0].historicoId, "novo:recebimento:9");
  assert.equal(resultado[0].statusHistorico, "estornado");
  assert.equal(resultado[2].tipo, "debito_comanda");
});

test("rejeita total agregado fora de inteiro seguro", () => {
  assert.throws(() => somarCentavosHistorico(Number.MAX_SAFE_INTEGER, 1), /inteiro seguro/i);
});

test("aloca créditos cronologicamente sem reabrir débito quitado por cobrança posterior", () => {
  const saldos = calcularSaldosDebitos([
    { id: 1, tipo: "debito", valorCentavos: 1000, estornaLancamentoId: null },
    { id: 2, tipo: "credito", valorCentavos: 1000, estornaLancamentoId: null },
    { id: 3, tipo: "debito", valorCentavos: 500, estornaLancamentoId: null },
  ]);
  assert.equal(saldos.get(1), 0);
  assert.equal(saldos.get(3), 500);
});

test("retira do rateio contábil um lançamento e seu estorno", () => {
  const saldos = calcularSaldosDebitos([
    { id: 1, tipo: "debito", valorCentavos: 1000, estornaLancamentoId: null },
    { id: 2, tipo: "credito", valorCentavos: 1000, estornaLancamentoId: 1 },
  ]);
  assert.equal(saldos.has(1), false);
});

test("adaptador integra legado, rateio imediato, débito e recebimento parcial sem duplicar valores", async () => {
  const f = await createTestDb();
  try {
    const [p] = await f.db.insert(produto).values({ nome: "Litrão", preco: 10, tipoEstoque: "unidade" }).returning();
    const [antiga] = await f.db.insert(venda).values({ total: 10, totalFinal: 10, formaPagamento: "pix", createdAt: new Date("2026-10-01T15:00:00Z") }).returning();
    await f.db.insert(vendaItem).values({ vendaId: antiga!.id, produtoId: p!.id, nomeProduto: p!.nome, quantidade: 1, precoUnitario: 10, subtotal: 10 });

    const [caixa] = await f.db.insert(caixaSessao).values({ dataOperacional: "2026-10-02", fundoInicialCentavos: 0, abertaAt: new Date("2026-10-02T12:00:00Z") }).returning();
    const [pessoa] = await f.db.insert(cliente).values({ nome: "Bruno" }).returning();
    const [conta] = await f.db.insert(comanda).values({ identificador: "Bruno", clienteId: pessoa!.id, total: 3 }).returning();
    const [novo] = await f.db.insert(consumo).values({ caixaId: caixa!.id, idempotencyKey: "hist-split", totalBrutoCentavos: 1000, totalFinalCentavos: 1000, createdAt: new Date("2026-10-02T15:00:00Z") }).returning();
    const [item] = await f.db.insert(consumoItem).values({ consumoId: novo!.id, produtoId: p!.id, nomeProduto: p!.nome, quantidade: 1, precoUnitarioCentavos: 1000, subtotalCentavos: 1000 }).returning();
    const [debito] = await f.db.insert(comandaLancamento).values({ comandaId: conta!.id, tipo: "debito", valorCentavos: 500, descricao: "Metade", origemTipo: "consumo", origemId: novo!.id }).returning();
    await f.db.insert(rateio).values([
      { consumoItemId: item!.id, destino: "pagamento_imediato", valorCentavos: 500 },
      { consumoItemId: item!.id, destino: "comanda", valorCentavos: 500, comandaId: conta!.id, comandaLancamentoId: debito!.id },
    ]);
    const [imediato] = await f.db.insert(recebimento).values({ caixaId: caixa!.id, consumoId: novo!.id, idempotencyKey: "hist-imediato", totalCentavos: 500, createdAt: new Date("2026-10-02T15:00:00Z") }).returning();
    await f.db.insert(recebimentoParcela).values({ recebimentoId: imediato!.id, formaPagamento: "pix", valorCentavos: 500 });
    const [parcial] = await f.db.insert(recebimento).values({ caixaId: caixa!.id, comandaId: conta!.id, idempotencyKey: "hist-parcial", totalCentavos: 200, createdAt: new Date("2026-10-03T15:00:00Z") }).returning();
    await f.db.insert(recebimentoParcela).values({ recebimentoId: parcial!.id, formaPagamento: "dinheiro", valorCentavos: 200 });
    const [creditoParcial] = await f.db.insert(comandaLancamento).values({ comandaId: conta!.id, tipo: "credito", valorCentavos: 200, descricao: "Parcial", origemTipo: "recebimento", origemId: parcial!.id }).returning();

    const historico = await listarHistorico({ limit: 20 }, f.db);
    assert.equal(historico.filter((registro) => registro.origem === "legado").length, 1);
    const vendaImediata = historico.find((registro) => registro.historicoId === `novo:recebimento:${imediato.id}`)!;
    const atividade = historico.find((registro) => registro.historicoId === `novo:debito:${novo.id}`)!;
    const pagamento = historico.find((registro) => registro.historicoId === `novo:recebimento:${parcial.id}`)!;
    assert.equal(vendaImediata.itens[0].subtotal, 5);
    assert.equal(vendaImediata.itens[0].quantidade, 1);
    assert.equal(vendaImediata.itens[0].precoUnitario, 5);
    assert.equal(atividade.itens[0].subtotal, 5);
    assert.equal(atividade.itens[0].quantidade, 1);
    assert.equal(atividade.itens[0].precoUnitario, 5);
    assert.equal(atividade.statusHistorico, "pendente");
    assert.equal(atividade.destinos?.[0].saldoRestanteCentavos, 300);
    assert.match(pagamento.createdAt, /^2026-10-03/);
    assert.equal(pagamento.saldoRestanteCentavos, 300);

    await f.db.update(recebimento).set({ status: "estornado" }).where(eq(recebimento.id, parcial!.id));
    await f.db.insert(comandaLancamento).values({ comandaId: conta!.id, tipo: "debito", valorCentavos: 200, descricao: "Estorno parcial", origemTipo: "estorno_recebimento", origemId: parcial!.id, estornaLancamentoId: creditoParcial!.id });
    const aposEstorno = await listarHistorico({ status: "estornado" }, f.db);
    assert.equal(aposEstorno.some((registro) => registro.historicoId === `novo:recebimento:${parcial!.id}`), true);
  } finally {
    await f.close();
  }
});
