import { and, desc, eq, gte, inArray, lt } from "drizzle-orm";
import { obterDbPostgres, type PostgresDb } from "@/db/postgres";
import { caixaSessao, comanda, consumo, consumoItem, despesa, produto, recebimento, recebimentoParcela, rateio } from "@/db/schema.postgres";
import { dataOperacional } from "@/lib/domain/business-date";
import { dataOperacionalDashboard, horaOperacionalDashboard, parseDashboardPeriod, type DashboardPeriodInput } from "@/lib/domain/dashboard-period";
import { obterStatusEstoque } from "@/lib/domain/stock-status";
import { obterCaixaAtual } from "@/lib/services/cash-register-service";
import { obterResumoMensal } from "@/lib/services/finance-service";
import { obterSaldos } from "@/lib/services/inventory-service";

export async function obterDashboard(agora = new Date(), conexao: PostgresDb = obterDbPostgres()) {
  const hoje = dataOperacional(agora);
  const mes = hoje.slice(0, 7);
  const inicioMes = `${mes}-01`;
  const proximoMes = new Date(`${inicioMes}T12:00:00`).getMonth() === 11 ? `${Number(mes.slice(0, 4)) + 1}-01` : `${mes.slice(0, 5)}${String(Number(mes.slice(5)) + 1).padStart(2, "0")}-01`;
  const caixa = await obterCaixaAtual(conexao, agora);
  const resumoMensal = await obterResumoMensal(mes, conexao);
  const consumosMes = await conexao.select({ data: caixaSessao.dataOperacional, total: consumo.totalFinalCentavos })
    .from(consumo).innerJoin(caixaSessao, eq(caixaSessao.id, consumo.caixaId))
    .where(and(gte(caixaSessao.dataOperacional, inicioMes), lt(caixaSessao.dataOperacional, proximoMes), eq(consumo.status, "concluido")));
  const itensMes = await conexao.select({ nome: consumoItem.nomeProduto, quantidade: consumoItem.quantidade, total: consumoItem.subtotalCentavos })
    .from(consumoItem).innerJoin(consumo, eq(consumo.id, consumoItem.consumoId)).innerJoin(caixaSessao, eq(caixaSessao.id, consumo.caixaId))
    .where(and(gte(caixaSessao.dataOperacional, inicioMes), lt(caixaSessao.dataOperacional, proximoMes), eq(consumo.status, "concluido")));
  const porDia = new Map<string, number>();
  for (const item of consumosMes) porDia.set(item.data, (porDia.get(item.data) ?? 0) + item.total);
  const porProduto = new Map<string, { quantidade: number; totalCentavos: number }>();
  for (const item of itensMes) { const atual = porProduto.get(item.nome) ?? { quantidade: 0, totalCentavos: 0 }; atual.quantidade += item.quantidade; atual.totalCentavos += item.total; porProduto.set(item.nome, atual); }
  const despesasHoje = (await conexao.select().from(despesa).where(eq(despesa.data, hoje))).reduce((total, item) => total + item.valorCentavos, 0);
  const produtosControlados = (await conexao.select().from(produto)).filter((item) => item.tipoEstoque !== "sem_controle" && item.tipoEstoque !== "preparado").length;
  return { hoje, caixa: caixa ? { status: caixa.sessao.status, ...caixa.totais } : null, hojeDespesasCentavos: despesasHoje, mes: { ...resumoMensal, totalVendidoCentavos: consumosMes.reduce((total, item) => total + item.total, 0) }, evolucao: [...porDia].map(([data, totalCentavos]) => ({ data, totalCentavos })).sort((a, b) => a.data.localeCompare(b.data)), topProdutos: [...porProduto].map(([nome, dados]) => ({ nome, ...dados })).sort((a, b) => b.totalCentavos - a.totalCentavos).slice(0, 5), produtosControlados };
}

type MetodoRecebimento = "dinheiro" | "pix" | "cartao" | "cartao_debito" | "cartao_credito";
type SituacaoComandaDashboard = "aberta" | "fechada" | "cancelada";

export type DashboardV1 = {
  periodo: { preset: string; inicio: string; fim: string; granularidade: "hora" | "dia" | "semana" };
  metricas: {
    faturamento: { valorCentavos: number; comparacaoPercentual: number | null };
    quantidadeVendas: { valor: number; comparacaoPercentual: number | null };
    ticketMedio: { valorCentavos: number | null; comparacaoPercentual: number | null };
  };
  recebimentos: { totalCentavos: number; porMetodo: Array<{ id: MetodoRecebimento; label: string; valorCentavos: number }> };
  serie: Array<{ chave: string; label: string; totalCentavos: number }>;
  topProdutos: Array<{ produtoId: number; nome: string; quantidade: number; totalCentavos: number }>;
  comandas: { abertas: number; saldoPendenteCentavos: number; antigas: number };
  alertasEstoque: { baixos: Array<{ produtoId: number; nome: string }>; semEstoque: Array<{ produtoId: number; nome: string }>; semMinimoConfigurado: Array<{ produtoId: number; nome: string }> };
  ultimasVendas: Array<{ consumoId: number; createdAt: string; totalCentavos: number; tipo: "venda_rapida" | "comanda" | "dividida"; descricao: string; situacaoComanda: SituacaoComandaDashboard | null; formaPagamentoLabel: string }>;
};

function somar(valores: number[]) {
  return valores.reduce((total, valor) => {
    const proximo = total + valor;
    if (!Number.isSafeInteger(proximo)) throw new RangeError("Total do dashboard excede o limite de inteiro seguro.");
    return proximo;
  }, 0);
}

function percentualComparacao(atual: number | null, anterior: number | null) {
  if (atual == null || anterior == null || anterior === 0) return null;
  return Math.round(((atual - anterior) / anterior) * 1000) / 10;
}

function tipoMetodo(formaPagamento: string, tipoCartao: string | null): MetodoRecebimento {
  if (formaPagamento === "cartao") {
    if (tipoCartao === "credito") return "cartao_credito";
    if (tipoCartao === "debito") return "cartao_debito";
    return "cartao";
  }
  return formaPagamento === "pix" ? "pix" : "dinheiro";
}

const METODOS: Record<MetodoRecebimento, string> = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  cartao: "Cartão",
  cartao_debito: "Cartão de débito",
  cartao_credito: "Cartão de crédito",
};

const ORDEM_METODOS: MetodoRecebimento[] = ["dinheiro", "pix", "cartao", "cartao_debito", "cartao_credito"];

async function resumoFinanceiro(inicio: Date, fim: Date, conexao: PostgresDb) {
  const consumos = await conexao.select().from(consumo).where(and(eq(consumo.status, "concluido"), gte(consumo.createdAt, inicio), lt(consumo.createdAt, fim)));
  const faturamentoCentavos = somar(consumos.map((item) => item.totalFinalCentavos));
  return { consumos, faturamentoCentavos, quantidadeVendas: consumos.length, ticketMedioCentavos: consumos.length ? Math.round(faturamentoCentavos / consumos.length) : null };
}

function chaveSerie(data: Date, granularidade: DashboardV1["periodo"]["granularidade"]) {
  const dia = dataOperacionalDashboard(data);
  if (granularidade === "hora") {
    const hora = horaOperacionalDashboard(data).toString().padStart(2, "0");
    return { chave: `${dia}T${hora}`, label: `${hora}:00` };
  }
  if (granularidade === "semana") {
    const base = new Date(`${dia}T12:00:00.000Z`);
    const deslocamento = (base.getUTCDay() + 6) % 7;
    const inicioSemana = new Date(base.getTime() - deslocamento * 86_400_000).toISOString().slice(0, 10);
    return { chave: inicioSemana, label: inicioSemana };
  }
  return { chave: dia, label: dia.slice(5).split("-").reverse().join("/") };
}

function preencherSerie(
  serie: Map<string, { label: string; totalCentavos: number }>,
  inicio: Date,
  fim: Date,
  granularidade: DashboardV1["periodo"]["granularidade"],
) {
  const completa = new Map(serie);
  const passo = granularidade === "hora" ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  for (let cursor = inicio.getTime(); cursor < fim.getTime(); cursor += passo) {
    const bucket = chaveSerie(new Date(cursor), granularidade);
    if (!completa.has(bucket.chave)) completa.set(bucket.chave, { label: bucket.label, totalCentavos: 0 });
  }
  return [...completa].map(([chave, dados]) => ({ chave, ...dados })).sort((a, b) => a.chave.localeCompare(b.chave));
}

export async function obterDashboardV1(input: DashboardPeriodInput = {}, conexao: PostgresDb = obterDbPostgres(), agora = new Date()): Promise<DashboardV1> {
  const periodo = parseDashboardPeriod(input, agora);
  // O cliente PostgreSQL desta aplicação trabalha com uma conexão por
  // instância. Rodar as duas leituras em paralelo acumula trabalho na mesma
  // fila; em sequência mantém o carregamento previsível.
  const atual = await resumoFinanceiro(periodo.current.inicio, periodo.current.fim, conexao);
  const anterior = await resumoFinanceiro(periodo.previous.inicio, periodo.previous.fim, conexao);

  const recebimentosAtuais = await conexao.select().from(recebimento).where(and(eq(recebimento.status, "confirmado"), gte(recebimento.createdAt, periodo.current.inicio), lt(recebimento.createdAt, periodo.current.fim)));
  const idsRecebimento = recebimentosAtuais.map((item) => item.id);
  const parcelas = idsRecebimento.length ? await conexao.select().from(recebimentoParcela).where(inArray(recebimentoParcela.recebimentoId, idsRecebimento)) : [];
  const porMetodo = new Map<MetodoRecebimento, number>();
  for (const parcela of parcelas) {
    const metodo = tipoMetodo(parcela.formaPagamento, parcela.tipoCartao);
    porMetodo.set(metodo, somar([porMetodo.get(metodo) ?? 0, parcela.valorCentavos]));
  }
  const pagamentos = ORDEM_METODOS
    .filter((metodo) => (porMetodo.get(metodo) ?? 0) > 0)
    .map((id) => ({ id, label: METODOS[id], valorCentavos: porMetodo.get(id) ?? 0 }));

  const itens = atual.consumos.length ? await conexao.select().from(consumoItem).where(inArray(consumoItem.consumoId, atual.consumos.map((item) => item.id))) : [];
  const produtos = new Map<number, { nome: string; quantidade: number; totalCentavos: number }>();
  for (const item of itens) {
    const anteriorProduto = produtos.get(item.produtoId) ?? { nome: item.nomeProduto, quantidade: 0, totalCentavos: 0 };
    produtos.set(item.produtoId, { nome: anteriorProduto.nome, quantidade: anteriorProduto.quantidade + item.quantidade, totalCentavos: somar([anteriorProduto.totalCentavos, item.subtotalCentavos]) });
  }

  const serieMap = new Map<string, { label: string; totalCentavos: number }>();
  for (const item of atual.consumos) {
    const chave = chaveSerie(item.createdAt, periodo.granularidade);
    const anteriorSerie = serieMap.get(chave.chave) ?? { label: chave.label, totalCentavos: 0 };
    serieMap.set(chave.chave, { label: chave.label, totalCentavos: somar([anteriorSerie.totalCentavos, item.totalFinalCentavos]) });
  }

  const comandasAbertas = await conexao.select().from(comanda).where(eq(comanda.status, "aberta"));
  const limiteAntigas = new Date(agora.getTime() - 24 * 60 * 60 * 1000);
  const produtosControlados = (await conexao.select().from(produto).where(eq(produto.ativo, true))).filter((item) => item.tipoEstoque === "unidade" || item.tipoEstoque === "liquido");
  const saldos = await obterSaldos(produtosControlados.map((item) => item.id), conexao);
  const baixos: Array<{ produtoId: number; nome: string }> = [];
  const semEstoque: Array<{ produtoId: number; nome: string }> = [];
  const semMinimoConfigurado: Array<{ produtoId: number; nome: string }> = [];
  for (const item of produtosControlados) {
    const status = obterStatusEstoque(item, saldos[item.id]);
    if (status === "baixo") baixos.push({ produtoId: item.id, nome: item.nome });
    if (status === "sem_estoque") semEstoque.push({ produtoId: item.id, nome: item.nome });
    if (item.estoqueMinimo === 0) semMinimoConfigurado.push({ produtoId: item.id, nome: item.nome });
  }

  const ultimos = await conexao.select().from(consumo).where(eq(consumo.status, "concluido")).orderBy(desc(consumo.createdAt), desc(consumo.id)).limit(5);
  const idsUltimos = ultimos.map((item) => item.id);
  const itensUltimos = idsUltimos.length ? await conexao.select().from(consumoItem).where(inArray(consumoItem.consumoId, idsUltimos)) : [];
  const rateiosUltimos = itensUltimos.length ? await conexao.select().from(rateio).where(inArray(rateio.consumoItemId, itensUltimos.map((item) => item.id))) : [];
  const recebimentosUltimos = idsUltimos.length ? await conexao.select().from(recebimento).where(and(eq(recebimento.status, "confirmado"), inArray(recebimento.consumoId, idsUltimos))) : [];
  const parcelasUltimas = recebimentosUltimos.length ? await conexao.select().from(recebimentoParcela).where(inArray(recebimentoParcela.recebimentoId, recebimentosUltimos.map((item) => item.id))) : [];
  const recibosPorConsumo = new Map<number, number[]>();
  for (const recibo of recebimentosUltimos) recibosPorConsumo.set(recibo.consumoId!, [...(recibosPorConsumo.get(recibo.consumoId!) ?? []), recibo.id]);
  const formasPorRecibo = new Map<number, string[]>();
  for (const parcela of parcelasUltimas) {
    const formas = formasPorRecibo.get(parcela.recebimentoId) ?? [];
    formas.push(METODOS[tipoMetodo(parcela.formaPagamento, parcela.tipoCartao)]);
    formasPorRecibo.set(parcela.recebimentoId, formas);
  }
  const tipoPorConsumo = new Map<number, "venda_rapida" | "comanda" | "dividida">();
  const itensPorConsumo = new Map<number, number>();
  for (const item of itensUltimos) itensPorConsumo.set(item.id, item.consumoId);
  const descricoesPorConsumo = new Map<number, string[]>();
  for (const item of itensUltimos) descricoesPorConsumo.set(item.consumoId, [...(descricoesPorConsumo.get(item.consumoId) ?? []), item.nomeProduto]);
  const comandasPorConsumo = new Map<number, Set<number>>();
  for (const parte of rateiosUltimos) {
    const consumoId = itensPorConsumo.get(parte.consumoItemId);
    if (!consumoId) continue;
    if (parte.comandaId) comandasPorConsumo.set(consumoId, new Set([...(comandasPorConsumo.get(consumoId) ?? []), parte.comandaId]));
    const anteriorTipo = tipoPorConsumo.get(consumoId);
    if (!anteriorTipo) tipoPorConsumo.set(consumoId, parte.destino === "comanda" ? "comanda" : "venda_rapida");
    else if ((anteriorTipo === "comanda" && parte.destino === "pagamento_imediato") || (anteriorTipo === "venda_rapida" && parte.destino === "comanda")) tipoPorConsumo.set(consumoId, "dividida");
  }
  const idsComandasDasUltimasVendas = [...new Set(rateiosUltimos.flatMap((parte) => parte.comandaId ? [parte.comandaId] : []))];
  const situacoesDasComandas = new Map<number, SituacaoComandaDashboard>();
  if (idsComandasDasUltimasVendas.length) {
    for (const item of await conexao.select({ id: comanda.id, status: comanda.status }).from(comanda).where(inArray(comanda.id, idsComandasDasUltimasVendas))) {
      situacoesDasComandas.set(item.id, item.status);
    }
  }

  return {
    periodo: { preset: periodo.preset, inicio: periodo.current.inicioData, fim: periodo.current.fimData, granularidade: periodo.granularidade },
    metricas: {
      faturamento: { valorCentavos: atual.faturamentoCentavos, comparacaoPercentual: percentualComparacao(atual.faturamentoCentavos, anterior.faturamentoCentavos) },
      quantidadeVendas: { valor: atual.quantidadeVendas, comparacaoPercentual: percentualComparacao(atual.quantidadeVendas, anterior.quantidadeVendas) },
      ticketMedio: { valorCentavos: atual.ticketMedioCentavos, comparacaoPercentual: percentualComparacao(atual.ticketMedioCentavos, anterior.ticketMedioCentavos) },
    },
    recebimentos: { totalCentavos: somar(pagamentos.map((item) => item.valorCentavos)), porMetodo: pagamentos },
    serie: preencherSerie(serieMap, periodo.current.inicio, periodo.current.fim, periodo.granularidade),
    topProdutos: [...produtos].map(([produtoId, dados]) => ({ produtoId, ...dados })).sort((a, b) => b.quantidade - a.quantidade || b.totalCentavos - a.totalCentavos).slice(0, 5),
    comandas: { abertas: comandasAbertas.length, saldoPendenteCentavos: somar(comandasAbertas.map((item) => Math.round(item.total * 100))), antigas: comandasAbertas.filter((item) => item.createdAt < limiteAntigas).length },
    alertasEstoque: { baixos, semEstoque, semMinimoConfigurado },
    ultimasVendas: ultimos.map((item) => {
      const recibos = recibosPorConsumo.get(item.id) ?? [];
      const formas = recibos.flatMap((id) => formasPorRecibo.get(id) ?? []);
      const produtosDaVenda = [...new Set(descricoesPorConsumo.get(item.id) ?? [])];
      const descricao = produtosDaVenda.length > 1 ? `${produtosDaVenda[0]} e +${produtosDaVenda.length - 1} item(ns)` : produtosDaVenda[0] ?? "Venda sem itens identificados";
      const comandasRelacionadas = [...(comandasPorConsumo.get(item.id) ?? [])];
      const situacaoComanda = comandasRelacionadas.length === 1 ? situacoesDasComandas.get(comandasRelacionadas[0]) ?? null : null;
      const formaPagamentoLabel = formas.length
        ? [...new Set(formas)].join(" + ")
        : situacaoComanda === "fechada"
          ? "Quitada pela comanda"
          : situacaoComanda === "aberta"
            ? "Pendente na comanda"
            : "Em aberto";
      return { consumoId: item.id, createdAt: item.createdAt.toISOString(), totalCentavos: item.totalFinalCentavos, tipo: tipoPorConsumo.get(item.id) ?? "venda_rapida", descricao, situacaoComanda, formaPagamentoLabel };
    }),
  };
}
