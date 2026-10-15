import assert from "node:assert/strict";
import test from "node:test";
import { createPostgresTestDb } from "@/test/create-postgres-test-db";
import { caixaSessao, comanda, consumo, consumoItem, produto, rateio, recebimento, recebimentoParcela } from "@/db/schema.postgres";
import { obterDashboardV1 } from "./dashboard-service";

test("separa faturamento de recebimento posterior de comanda", async () => {
  const fixture = await createPostgresTestDb();
  try {
    const [caixa] = await fixture.db.insert(caixaSessao).values({ dataOperacional: "2026-10-08", fundoInicialCentavos: 0 }).returning();
    const [itemCatalogo] = await fixture.db.insert(produto).values({ nome: "Whisky", preco: 20, tipoEstoque: "sem_controle" }).returning();
    const [consumoComanda] = await fixture.db.insert(consumo).values({ caixaId: caixa.id, idempotencyKey: "consumo-dashboard", totalBrutoCentavos: 2000, totalFinalCentavos: 1800, createdAt: new Date("2026-10-08T14:00:00.000Z") }).returning();
    const [itemConsumo] = await fixture.db.insert(consumoItem).values({ consumoId: consumoComanda.id, produtoId: itemCatalogo.id, nomeProduto: itemCatalogo.nome, quantidade: 1, precoUnitarioCentavos: 2000, subtotalCentavos: 1800 }).returning();
    const [conta] = await fixture.db.insert(comanda).values({ identificador: "Cliente", status: "aberta", total: 18, createdAt: new Date("2026-10-08T14:00:00.000Z") }).returning();
    await fixture.db.insert(rateio).values({ consumoItemId: itemConsumo.id, destino: "comanda", valorCentavos: 1800, comandaId: conta.id });
    const [recebimentoPosterior] = await fixture.db.insert(recebimento).values({ caixaId: caixa.id, comandaId: conta.id, idempotencyKey: "recebimento-dashboard", totalCentavos: 1800, status: "confirmado", createdAt: new Date("2026-10-09T14:00:00.000Z") }).returning();
    await fixture.db.insert(recebimentoParcela).values({ recebimentoId: recebimentoPosterior.id, formaPagamento: "cartao", tipoCartao: "credito", valorCentavos: 1800 });

    const dashboard = await obterDashboardV1({ periodo: "hoje" }, fixture.db, new Date("2026-10-08T15:30:00.000Z"));

    assert.equal(dashboard.metricas.faturamento.valorCentavos, 1800);
    assert.equal(dashboard.recebimentos.totalCentavos, 0);
    assert.equal(dashboard.metricas.quantidadeVendas.valor, 1);
    assert.equal(dashboard.ultimasVendas[0]?.descricao, "Whisky");
    assert.equal(dashboard.ultimasVendas[0]?.situacaoComanda, "aberta");
    assert.equal(dashboard.serie.length, 13);
    assert.equal(dashboard.serie.find((item) => item.chave === "2026-10-08T00")?.totalCentavos, 0);
  } finally {
    await fixture.close();
  }
});

test("ignora consumos e recebimentos estornados, mas discrimina débito e crédito", async () => {
  const fixture = await createPostgresTestDb();
  try {
    const [caixa] = await fixture.db.insert(caixaSessao).values({ dataOperacional: "2026-10-08", fundoInicialCentavos: 0 }).returning();
    const [itemCatalogo] = await fixture.db.insert(produto).values({ nome: "Energético", preco: 10, tipoEstoque: "sem_controle" }).returning();
    const [concluido] = await fixture.db.insert(consumo).values({ caixaId: caixa.id, idempotencyKey: "ativo", totalBrutoCentavos: 1000, totalFinalCentavos: 1000, createdAt: new Date("2026-10-08T14:00:00.000Z") }).returning();
    await fixture.db.insert(consumoItem).values({ consumoId: concluido.id, produtoId: itemCatalogo.id, nomeProduto: itemCatalogo.nome, quantidade: 2, precoUnitarioCentavos: 500, subtotalCentavos: 1000 });
    await fixture.db.insert(consumo).values({ caixaId: caixa.id, idempotencyKey: "estornado", status: "estornado", totalBrutoCentavos: 500, totalFinalCentavos: 500, createdAt: new Date("2026-10-08T14:00:00.000Z") });
    const [ativo] = await fixture.db.insert(recebimento).values({ caixaId: caixa.id, consumoId: concluido.id, idempotencyKey: "ativo-recebimento", totalCentavos: 1000, status: "confirmado", createdAt: new Date("2026-10-08T14:30:00.000Z") }).returning();
    const [estornado] = await fixture.db.insert(recebimento).values({ caixaId: caixa.id, idempotencyKey: "estornado-recebimento", totalCentavos: 500, status: "estornado", createdAt: new Date("2026-10-08T14:40:00.000Z") }).returning();
    await fixture.db.insert(recebimentoParcela).values([{ recebimentoId: ativo.id, formaPagamento: "cartao", tipoCartao: "debito", valorCentavos: 400 }, { recebimentoId: ativo.id, formaPagamento: "pix", valorCentavos: 600 }, { recebimentoId: estornado.id, formaPagamento: "cartao", tipoCartao: "credito", valorCentavos: 500 }]);

    const dashboard = await obterDashboardV1({ periodo: "hoje" }, fixture.db, new Date("2026-10-08T15:30:00.000Z"));

    assert.equal(dashboard.metricas.faturamento.valorCentavos, 1000);
    assert.equal(dashboard.recebimentos.totalCentavos, 1000);
    assert.deepEqual(dashboard.recebimentos.porMetodo.map((item) => [item.id, item.valorCentavos]), [["pix", 600], ["cartao_debito", 400]]);
  } finally {
    await fixture.close();
  }
});

test("mantém o estado operacional fora do filtro financeiro", async () => {
  const fixture = await createPostgresTestDb();
  try {
    const [itemSemSaldo] = await fixture.db.insert(produto).values({ nome: "Cerveja sem saldo", preco: 10, tipoEstoque: "unidade", estoqueMinimo: 2 }).returning();
    const [itemSemMinimo] = await fixture.db.insert(produto).values({ nome: "Produto sem mínimo", preco: 10, tipoEstoque: "unidade" }).returning();
    await fixture.db.insert(comanda).values({ identificador: "Comanda antiga", status: "aberta", total: 27.5, createdAt: new Date("2026-10-06T12:00:00.000Z") });

    const dashboard = await obterDashboardV1({ periodo: "hoje" }, fixture.db, new Date("2026-10-08T15:30:00.000Z"));

    assert.equal(dashboard.comandas.abertas, 1);
    assert.equal(dashboard.comandas.saldoPendenteCentavos, 2750);
    assert.equal(dashboard.comandas.antigas, 1);
    assert.deepEqual(dashboard.alertasEstoque.semEstoque, [{ produtoId: itemSemSaldo.id, nome: itemSemSaldo.nome }, { produtoId: itemSemMinimo.id, nome: itemSemMinimo.nome }]);
    assert.deepEqual(dashboard.alertasEstoque.semMinimoConfigurado, [{ produtoId: itemSemMinimo.id, nome: itemSemMinimo.nome }]);
    assert.equal(dashboard.metricas.ticketMedio.valorCentavos, null);
    assert.equal(dashboard.metricas.faturamento.comparacaoPercentual, null);
  } finally {
    await fixture.close();
  }
});

test("ranqueia produtos por quantidade e limita as últimas movimentações aos cinco consumos globais", async () => {
  const fixture = await createPostgresTestDb();
  try {
    const [caixa] = await fixture.db.insert(caixaSessao).values({ dataOperacional: "2026-10-08", fundoInicialCentavos: 0 }).returning();
    const [produtoA] = await fixture.db.insert(produto).values({ nome: "Produto A", preco: 10, tipoEstoque: "sem_controle" }).returning();
    const [produtoB] = await fixture.db.insert(produto).values({ nome: "Produto B", preco: 10, tipoEstoque: "sem_controle" }).returning();
    for (let indice = 0; indice < 6; indice += 1) {
      const catalogo = indice < 2 ? produtoB : produtoA;
      const quantidade = indice < 2 ? 1 : 2;
      const hora = String(5 + indice).padStart(2, "0");
      const [registro] = await fixture.db.insert(consumo).values({ caixaId: caixa.id, idempotencyKey: `movimento-${indice}`, totalBrutoCentavos: quantidade * 1000, totalFinalCentavos: quantidade * 1000, createdAt: new Date(`2026-10-08T${hora}:00:00.000Z`) }).returning();
      await fixture.db.insert(consumoItem).values({ consumoId: registro.id, produtoId: catalogo.id, nomeProduto: `${catalogo.nome} ${indice}`, quantidade, precoUnitarioCentavos: 1000, subtotalCentavos: quantidade * 1000 });
    }

    const dashboard = await obterDashboardV1({ periodo: "hoje" }, fixture.db, new Date("2026-10-08T15:30:00.000Z"));

    assert.equal(dashboard.topProdutos[0]?.produtoId, produtoA.id);
    assert.equal(dashboard.topProdutos[0]?.quantidade, 8);
    assert.equal(dashboard.ultimasVendas.length, 5);
    assert.equal(dashboard.ultimasVendas[0]?.descricao, "Produto A 5");
  } finally {
    await fixture.close();
  }
});
