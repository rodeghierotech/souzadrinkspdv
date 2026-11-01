import { obterDbPostgres, type PostgresDb } from "@/db/postgres";
import {
  cliente,
  caixaSessao,
  comanda,
  comandaLancamento,
  consumo,
  consumoItem,
  rateio,
  recebimento,
  recebimentoParcela,
  sangriaCaixa,
  venda,
  vendaItem,
  type FormaPagamento,
} from "@/db/schema.postgres";
import { desc, inArray } from "drizzle-orm";
import { dataOperacional } from "@/lib/domain/business-date";

export type OrigemHistorico = "legado" | "novo";
export type TipoHistorico = "venda" | "recebimento_comanda" | "debito_comanda" | "abertura_caixa" | "fechamento_caixa" | "sangria_caixa";
export type StatusHistorico = "confirmado" | "pendente" | "estornado";

export type RegistroHistorico = {
  historicoId: string;
  origem: OrigemHistorico;
  tipo: TipoHistorico;
  statusHistorico: StatusHistorico;
  id: number;
  consumoId?: number;
  total: number;
  totalCentavos: number;
  descontoValor: number | null;
  descontoPercentual: number | null;
  totalFinal: number;
  formaPagamento: FormaPagamento | "misto" | null;
  formaPagamentoLabel: string;
  valorRecebido: number | null;
  troco: number | null;
  createdAt: string;
  itens: Array<{
    id: number;
    vendaId: number;
    produtoId: number;
    nomeProduto: string;
    quantidade: number;
    precoUnitario: number;
    subtotal: number;
  }>;
  parcelas?: Array<{ formaPagamento: FormaPagamento; tipoCartao?: "debito" | "credito" | null; valorCentavos: number }>;
  destinos?: Array<{ label: string; tipo: "imediato" | "comanda"; valorCentavos: number; saldoRestanteCentavos: number | null }>;
  comandaLabel?: string | null;
  comandaId?: number;
  clienteLabel?: string | null;
  saldoRestanteCentavos?: number | null;
  detalhes?: Array<{ label: string; value: string }>;
  podeCancelar?: boolean;
};

export type FiltrosHistorico = {
  limit?: number;
  dataInicio?: string;
  dataFim?: string;
  busca?: string;
  status?: "todos" | StatusHistorico;
  formaPagamento?: "todos" | FormaPagamento | "misto" | "nao_informado";
};

export function somarCentavosHistorico(atual: number, parcela: number) {
  const total = atual + parcela;
  if (!Number.isSafeInteger(total)) throw new RangeError("O total do histórico excede o limite de inteiro seguro.");
  return total;
}

type LancamentoParaAlocacao = {
  id: number;
  tipo: "debito" | "credito";
  valorCentavos: number;
  estornaLancamentoId: number | null;
};

export function calcularSaldosDebitos(lancamentos: LancamentoParaAlocacao[]) {
  const ordenados = [...lancamentos].sort((a, b) => a.id - b.id);
  const originaisEstornados = new Set(ordenados.flatMap((item) => item.estornaLancamentoId == null ? [] : [item.estornaLancamentoId]));
  const lancamentosDeEstorno = new Set(ordenados.filter((item) => item.estornaLancamentoId != null).map((item) => item.id));
  const saldos = new Map<number, number>();
  const fila: number[] = [];
  for (const item of ordenados) {
    if (!Number.isSafeInteger(item.valorCentavos) || item.valorCentavos <= 0) throw new RangeError("Lançamento inválido no histórico.");
    if (originaisEstornados.has(item.id) || lancamentosDeEstorno.has(item.id)) continue;
    if (item.tipo === "debito") {
      saldos.set(item.id, item.valorCentavos);
      fila.push(item.id);
      continue;
    }
    let credito = item.valorCentavos;
    while (credito > 0 && fila.length > 0) {
      const debitoId = fila[0];
      const saldo = saldos.get(debitoId) ?? 0;
      const abatimento = Math.min(saldo, credito);
      saldos.set(debitoId, saldo - abatimento);
      credito -= abatimento;
      if ((saldos.get(debitoId) ?? 0) === 0) fila.shift();
    }
  }
  return saldos;
}

function iso(data: Date) {
  if (!(data instanceof Date) || Number.isNaN(data.getTime())) throw new RangeError("Data inválida no histórico.");
  return data.toISOString();
}

function rotuloPagamento(forma: RegistroHistorico["formaPagamento"], tipoCartao?: "debito" | "credito" | null) {
  if (!forma) return "Não informado";
  if (forma === "misto") return "Misto";
  return forma === "pix" ? "PIX" : forma === "cartao" ? tipoCartao === "debito" ? "Cartão de débito" : tipoCartao === "credito" ? "Cartão de crédito" : "Cartão" : "Dinheiro";
}

function formaDasParcelas(parcelas: Array<{ formaPagamento: FormaPagamento }>): RegistroHistorico["formaPagamento"] {
  const formas = new Set(parcelas.map((item) => item.formaPagamento));
  return formas.size === 1 ? parcelas[0]?.formaPagamento ?? null : formas.size > 1 ? "misto" : null;
}

export function ordenarEFiltrarHistorico(registros: RegistroHistorico[], filtros: FiltrosHistorico = {}) {
  const limite = Math.min(Math.max(Number.isSafeInteger(filtros.limit) ? filtros.limit! : 50, 1), 200);
  const busca = filtros.busca?.trim().toLocaleLowerCase("pt-BR");
  return registros
    .filter((registro) => {
      const dia = dataOperacional(new Date(registro.createdAt));
      if (filtros.dataInicio && dia < filtros.dataInicio) return false;
      if (filtros.dataFim && dia > filtros.dataFim) return false;
      if (filtros.status && filtros.status !== "todos" && registro.statusHistorico !== filtros.status) return false;
      if (filtros.formaPagamento && filtros.formaPagamento !== "todos") {
        if (filtros.formaPagamento === "nao_informado" && (registro.formaPagamento !== null || registro.tipo === "debito_comanda")) return false;
        if (filtros.formaPagamento !== "nao_informado" && registro.formaPagamento !== filtros.formaPagamento) return false;
      }
      if (busca) {
        const termos = [
          registro.clienteLabel,
          registro.comandaLabel,
          registro.formaPagamentoLabel,
          ...registro.itens.map((item) => item.nomeProduto),
          ...(registro.destinos?.map((destino) => destino.label) ?? []),
        ];
        if (!termos.some((termo) => termo?.toLocaleLowerCase("pt-BR").includes(busca))) return false;
      }
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.historicoId.localeCompare(a.historicoId))
    .slice(0, limite);
}

export async function listarHistorico(filtros: FiltrosHistorico = {}, conexao: PostgresDb = obterDbPostgres()): Promise<RegistroHistorico[]> {
  // Começa pelas fontes que realmente geram uma linha no histórico. Em uma base
  // recém-iniciada, evita consultas de itens, rateios e comandas que não têm
  // relação alguma para carregar.
  // Buscar no máximo o mesmo número de registros solicitado em cada fonte é
  // suficiente para calcular o histórico final ordenado: um registro que já
  // esteja fora dos N mais recentes da sua própria fonte não pode aparecer nos
  // N mais recentes do conjunto inteiro. Isso evita ler tabelas comerciais
  // completas a cada abertura da tela de caixa.
  const limiteFonte = Math.min(Math.max(Number.isSafeInteger(filtros.limit) ? filtros.limit! : 50, 1), 200);
  const vendasLegadas = await conexao.select().from(venda).orderBy(desc(venda.createdAt)).limit(limiteFonte);
  const consumos = await conexao.select().from(consumo).orderBy(desc(consumo.createdAt)).limit(limiteFonte);
  const recebimentos = await conexao.select().from(recebimento).orderBy(desc(recebimento.createdAt)).limit(limiteFonte);
  const caixas = await conexao.select().from(caixaSessao).orderBy(desc(caixaSessao.abertaAt)).limit(limiteFonte);
  const sangrias = await conexao.select().from(sangriaCaixa).orderBy(desc(sangriaCaixa.createdAt)).limit(limiteFonte);
  const vendaIds = vendasLegadas.map((item) => item.id);
  const consumoIds = consumos.map((item) => item.id);
  const recebimentoIds = recebimentos.map((item) => item.id);
  const itensLegados = vendaIds.length
    ? await conexao.select().from(vendaItem).where(inArray(vendaItem.vendaId, vendaIds))
    : [];
  const itensNovos = consumoIds.length
    ? await conexao.select().from(consumoItem).where(inArray(consumoItem.consumoId, consumoIds))
    : [];
  const parcelas = recebimentoIds.length
    ? await conexao.select().from(recebimentoParcela).where(inArray(recebimentoParcela.recebimentoId, recebimentoIds))
    : [];
  const itemIds = itensNovos.map((item) => item.id);
  const rateios = itemIds.length
    ? await conexao.select().from(rateio).where(inArray(rateio.consumoItemId, itemIds))
    : [];
  const comandaIds = [...new Set([
    ...recebimentos.flatMap((item) => item.comandaId == null ? [] : [item.comandaId]),
    ...rateios.flatMap((item) => item.comandaId == null ? [] : [item.comandaId]),
  ])];
  const comandas = comandaIds.length
    ? await conexao.select().from(comanda).where(inArray(comanda.id, comandaIds))
    : [];
  const clienteIds = [...new Set(comandas.flatMap((item) => item.clienteId == null ? [] : [item.clienteId]))];
  const clientes = clienteIds.length
    ? await conexao.select().from(cliente).where(inArray(cliente.id, clienteIds))
    : [];
  const lancamentos = comandaIds.length
    ? await conexao.select().from(comandaLancamento).where(inArray(comandaLancamento.comandaId, comandaIds))
    : [];

  const itensLegadosPorVenda = new Map<number, typeof itensLegados>();
  for (const item of itensLegados) itensLegadosPorVenda.set(item.vendaId, [...(itensLegadosPorVenda.get(item.vendaId) ?? []), item]);
  const itensPorConsumo = new Map<number, typeof itensNovos>();
  for (const item of itensNovos) itensPorConsumo.set(item.consumoId, [...(itensPorConsumo.get(item.consumoId) ?? []), item]);
  const rateiosPorConsumo = new Map<number, typeof rateios>();
  const itemPorId = new Map(itensNovos.map((item) => [item.id, item]));
  for (const parte of rateios) {
    const item = itemPorId.get(parte.consumoItemId);
    if (item) rateiosPorConsumo.set(item.consumoId, [...(rateiosPorConsumo.get(item.consumoId) ?? []), parte]);
  }
  const parcelasPorRecebimento = new Map<number, typeof parcelas>();
  for (const parcela of parcelas) parcelasPorRecebimento.set(parcela.recebimentoId, [...(parcelasPorRecebimento.get(parcela.recebimentoId) ?? []), parcela]);
  const comandaPorId = new Map(comandas.map((item) => [item.id, item]));
  const clientePorId = new Map(clientes.map((item) => [item.id, item]));
  const lancamentosPorComanda = new Map<number, typeof lancamentos>();
  for (const item of lancamentos) lancamentosPorComanda.set(item.comandaId, [...(lancamentosPorComanda.get(item.comandaId) ?? []), item]);
  const saldosDebitosPorComanda = new Map<number, Map<number, number>>();
  for (const [comandaId, itens] of lancamentosPorComanda) saldosDebitosPorComanda.set(comandaId, calcularSaldosDebitos(itens));
  const estornados = new Set(lancamentos.filter((item) => item.estornaLancamentoId).map((item) => item.estornaLancamentoId!));

  const registros: RegistroHistorico[] = vendasLegadas.map((registro) => {
    const totalCentavos = Math.round((registro.totalFinal ?? registro.total) * 100);
    if (!Number.isSafeInteger(totalCentavos)) throw new RangeError("Total legado inválido no histórico.");
    const forma = registro.formaPagamento ?? null;
    return {
      historicoId: `legado:venda:${registro.id}`,
      origem: "legado",
      tipo: "venda",
      statusHistorico: "confirmado",
      id: registro.id,
      total: registro.total,
      totalCentavos,
      descontoValor: registro.descontoValor,
      descontoPercentual: registro.descontoPercentual,
      totalFinal: registro.totalFinal ?? registro.total,
      formaPagamento: forma,
      formaPagamentoLabel: rotuloPagamento(forma),
      valorRecebido: registro.valorRecebido,
      troco: registro.troco,
      createdAt: iso(registro.createdAt),
      itens: (itensLegadosPorVenda.get(registro.id) ?? []).map((item) => ({
        id: item.id,
        vendaId: item.vendaId,
        produtoId: item.produtoId,
        nomeProduto: item.nomeProduto,
        quantidade: item.quantidade,
        precoUnitario: item.precoUnitario,
        subtotal: item.subtotal,
      })),
    };
  });

  for (const pagamento of recebimentos) {
    const partes = parcelasPorRecebimento.get(pagamento.id) ?? [];
    const forma = formaDasParcelas(partes);
    const conta = pagamento.comandaId ? comandaPorId.get(pagamento.comandaId) : null;
    const pessoa = conta?.clienteId ? clientePorId.get(conta.clienteId) : null;
    let saldoRestante: number | null = null;
    if (conta) {
      const credito = (lancamentosPorComanda.get(conta.id) ?? []).find((item) => item.origemTipo === "recebimento" && item.origemId === pagamento.id);
      if (credito) {
        saldoRestante = 0;
        for (const item of lancamentosPorComanda.get(conta.id) ?? []) {
          if (item.id > credito.id) continue;
          saldoRestante = somarCentavosHistorico(saldoRestante, item.tipo === "debito" ? item.valorCentavos : -item.valorCentavos);
        }
      }
    }
    const vendaNova = pagamento.consumoId ? consumos.find((item) => item.id === pagamento.consumoId) : null;
    const valorImediatoPorItem = new Map<number, number>();
    if (vendaNova) {
      for (const parte of rateiosPorConsumo.get(vendaNova.id) ?? []) {
        if (parte.destino !== "pagamento_imediato") continue;
        valorImediatoPorItem.set(
          parte.consumoItemId,
          somarCentavosHistorico(valorImediatoPorItem.get(parte.consumoItemId) ?? 0, parte.valorCentavos),
        );
      }
    }
    const vendaIntegral = Boolean(vendaNova && pagamento.totalCentavos === vendaNova.totalFinalCentavos);
    const itens = vendaNova ? (itensPorConsumo.get(vendaNova.id) ?? [])
      .filter((item) => valorImediatoPorItem.has(item.id))
      .map((item) => {
        const valorRateado = valorImediatoPorItem.get(item.id) ?? 0;
        const itemIntegral = valorRateado === item.subtotalCentavos;
        return {
          id: item.id,
          vendaId: vendaNova.id,
          produtoId: item.produtoId,
          nomeProduto: `${item.nomeProduto}${item.geloNovo === null ? "" : item.geloNovo ? " · Gelo novo" : " · Sem gelo"}${itemIntegral ? "" : " (parte rateada)"}`,
          quantidade: itemIntegral ? item.quantidade : 1,
          precoUnitario: itemIntegral ? item.precoUnitarioCentavos / 100 : valorRateado / 100,
          subtotal: valorRateado / 100,
        };
      }) : [];
    registros.push({
      historicoId: `novo:recebimento:${pagamento.id}`,
      origem: "novo",
      tipo: pagamento.comandaId ? "recebimento_comanda" : "venda",
      statusHistorico: pagamento.status === "estornado" ? "estornado" : "confirmado",
      id: pagamento.id,
      total: vendaIntegral && vendaNova ? vendaNova.totalBrutoCentavos / 100 : pagamento.totalCentavos / 100,
      totalCentavos: pagamento.totalCentavos,
      descontoValor: vendaIntegral && vendaNova ? vendaNova.descontoCentavos / 100 : null,
      descontoPercentual: null,
      totalFinal: pagamento.totalCentavos / 100,
      formaPagamento: forma,
      formaPagamentoLabel: rotuloPagamento(forma, partes[0]?.tipoCartao),
      valorRecebido: pagamento.valorRecebidoDinheiroCentavos == null ? null : pagamento.valorRecebidoDinheiroCentavos / 100,
      troco: pagamento.trocoCentavos == null ? null : pagamento.trocoCentavos / 100,
      createdAt: iso(pagamento.createdAt),
      itens,
      consumoId: vendaNova?.id,
      parcelas: partes.map((item) => ({ formaPagamento: item.formaPagamento, tipoCartao: item.tipoCartao, valorCentavos: item.valorCentavos })),
      comandaLabel: conta?.identificador ?? null,
      comandaId: pagamento.comandaId ?? undefined,
      clienteLabel: pessoa?.nome ?? null,
      saldoRestanteCentavos: saldoRestante,
    });
  }

  for (const registro of consumos) {
    const partesComanda = (rateiosPorConsumo.get(registro.id) ?? []).filter((item) => item.destino === "comanda");
    if (!partesComanda.length) continue;
    let totalCentavos = 0;
    for (const parte of partesComanda) totalCentavos = somarCentavosHistorico(totalCentavos, parte.valorCentavos);
    const valorComandaPorItem = new Map<number, number>();
    for (const parte of partesComanda) {
      valorComandaPorItem.set(
        parte.consumoItemId,
        somarCentavosHistorico(valorComandaPorItem.get(parte.consumoItemId) ?? 0, parte.valorCentavos),
      );
    }
    const lancamentosAtivos = partesComanda.map((item) => item.comandaLancamentoId).filter((id): id is number => Boolean(id));
    const tudoEstornado = lancamentosAtivos.length > 0 && lancamentosAtivos.every((id) => estornados.has(id));
    const destinos = new Map<number, number>();
    for (const parte of partesComanda) if (parte.comandaId) destinos.set(parte.comandaId, somarCentavosHistorico(destinos.get(parte.comandaId) ?? 0, parte.valorCentavos));
    const destinosDetalhados = [...destinos].map(([comandaId, valorCentavos]) => {
      const conta = comandaPorId.get(comandaId);
      const pessoa = conta?.clienteId ? clientePorId.get(conta.clienteId) : null;
      const saldo = (lancamentosPorComanda.get(comandaId) ?? []).reduce((total, item) => somarCentavosHistorico(total, item.tipo === "debito" ? item.valorCentavos : -item.valorCentavos), 0);
      return { label: pessoa?.nome ?? conta?.identificador ?? "Comanda", tipo: "comanda" as const, valorCentavos, saldoRestanteCentavos: saldo };
    });
    const quitado = lancamentosAtivos.length > 0 && partesComanda.every((parte) => {
      if (!parte.comandaId || !parte.comandaLancamentoId) return false;
      return (saldosDebitosPorComanda.get(parte.comandaId)?.get(parte.comandaLancamentoId) ?? parte.valorCentavos) === 0;
    });
    const consumoIntegralNaComanda = totalCentavos === registro.totalFinalCentavos;
    registros.push({
      historicoId: `novo:debito:${registro.id}`,
      origem: "novo",
      tipo: "debito_comanda",
      statusHistorico: tudoEstornado || registro.status === "estornado" ? "estornado" : quitado ? "confirmado" : "pendente",
      id: registro.id,
      total: consumoIntegralNaComanda ? registro.totalBrutoCentavos / 100 : totalCentavos / 100,
      totalCentavos,
      descontoValor: consumoIntegralNaComanda ? registro.descontoCentavos / 100 : null,
      descontoPercentual: null,
      totalFinal: totalCentavos / 100,
      formaPagamento: null,
      formaPagamentoLabel: "Lançado na comanda",
      valorRecebido: null,
      troco: null,
      createdAt: iso(registro.createdAt),
      itens: (itensPorConsumo.get(registro.id) ?? [])
        .filter((item) => valorComandaPorItem.has(item.id))
        .map((item) => {
          const valorRateado = valorComandaPorItem.get(item.id) ?? 0;
          const itemIntegral = valorRateado === item.subtotalCentavos;
          return {
            id: item.id,
            vendaId: registro.id,
            produtoId: item.produtoId,
          nomeProduto: `${item.nomeProduto}${item.geloNovo === null ? "" : item.geloNovo ? " · Gelo novo" : " · Sem gelo"}${itemIntegral ? "" : " (parte rateada)"}`,
            quantidade: itemIntegral ? item.quantidade : 1,
            precoUnitario: itemIntegral ? item.precoUnitarioCentavos / 100 : valorRateado / 100,
            subtotal: valorRateado / 100,
          };
        }),
      destinos: destinosDetalhados,
    });
  }

  for (const caixa of caixas) {
    registros.push({
      historicoId: `caixa:abertura:${caixa.id}`,
      origem: "novo",
      tipo: "abertura_caixa",
      statusHistorico: caixa.status === "cancelado" ? "estornado" : "confirmado",
      id: caixa.id,
      total: caixa.fundoInicialCentavos / 100,
      totalCentavos: caixa.fundoInicialCentavos,
      descontoValor: null,
      descontoPercentual: null,
      totalFinal: caixa.fundoInicialCentavos / 100,
      formaPagamento: null,
      formaPagamentoLabel: "Abertura de caixa",
      valorRecebido: null,
      troco: null,
      createdAt: iso(caixa.abertaAt),
      itens: [],
      detalhes: [{ label: "Data operacional", value: caixa.dataOperacional }, { label: "Fundo inicial", value: String(caixa.fundoInicialCentavos) }],
      podeCancelar: caixa.status === "aberto",
    });
    if (caixa.fechadaAt) {
      const agrupadas = new Map<string, { formaPagamento: FormaPagamento; tipoCartao: "debito" | "credito" | null; valorCentavos: number }>();
      for (const pagamento of recebimentos.filter((item) => item.caixaId === caixa.id && item.status === "confirmado")) {
        for (const parcela of parcelasPorRecebimento.get(pagamento.id) ?? []) {
          const chave = `${parcela.formaPagamento}:${parcela.tipoCartao ?? ""}`;
          const anterior = agrupadas.get(chave);
          agrupadas.set(chave, { formaPagamento: parcela.formaPagamento, tipoCartao: parcela.tipoCartao, valorCentavos: somarCentavosHistorico(anterior?.valorCentavos ?? 0, parcela.valorCentavos) });
        }
      }
      const parcelasFechamento = [...agrupadas.values()];
      const recebido = parcelasFechamento.reduce((total, parcela) => somarCentavosHistorico(total, parcela.valorCentavos), 0);
      registros.push({
        historicoId: `caixa:fechamento:${caixa.id}`,
        origem: "novo",
        tipo: "fechamento_caixa",
        statusHistorico: caixa.fechamentoCanceladoAt ? "estornado" : "confirmado",
        id: caixa.id,
        total: recebido / 100,
        totalCentavos: recebido,
        descontoValor: null,
        descontoPercentual: null,
        totalFinal: recebido / 100,
        formaPagamento: "misto",
        formaPagamentoLabel: "Fechamento de caixa",
        valorRecebido: null,
        troco: null,
        createdAt: iso(caixa.fechadaAt),
        itens: [],
        parcelas: parcelasFechamento,
        detalhes: [
          { label: "Data operacional", value: caixa.dataOperacional },
          ...(caixa.valorEsperadoDinheiroCentavos != null && caixa.valorContadoCentavos != null ? [
            { label: "Valor retirado", value: String(caixa.valorEsperadoDinheiroCentavos - caixa.valorContadoCentavos) },
            { label: "Fica no caixa", value: String(caixa.valorContadoCentavos) },
          ] : []),
        ],
        podeCancelar: caixa.status === "fechado",
      });
    }
  }
  const caixasPorId = new Map(caixas.map((caixa) => [caixa.id, caixa]));
  for (const sangria of sangrias) {
    const caixa = caixasPorId.get(sangria.caixaId);
    registros.push({ historicoId: `caixa:sangria:${sangria.id}`, origem: "novo", tipo: "sangria_caixa", statusHistorico: "confirmado", id: sangria.id, total: sangria.valorCentavos / 100, totalCentavos: sangria.valorCentavos, descontoValor: null, descontoPercentual: null, totalFinal: sangria.valorCentavos / 100, formaPagamento: null, formaPagamentoLabel: "Sangria de caixa", valorRecebido: null, troco: null, createdAt: iso(sangria.createdAt), itens: [], detalhes: [{ label: "Motivo", value: sangria.motivo }, ...(caixa ? [{ label: "Data operacional", value: caixa.dataOperacional }] : [])] });
  }

  return ordenarEFiltrarHistorico(registros, filtros);
}
