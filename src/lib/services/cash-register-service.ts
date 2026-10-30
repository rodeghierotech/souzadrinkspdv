import { and, eq, inArray } from "drizzle-orm";
import { obterDbPostgres, type PostgresDb, type PostgresTransaction } from "../../db/postgres";
import { caixaSessao, comandaLancamento, consumo, consumoItem, rateio, recebimento, recebimentoParcela, sangriaCaixa, type CaixaSessao } from "../../db/schema.postgres";
import { dataOperacional } from "../domain/business-date";

export type CaixaTx = PostgresTransaction;
type Conexao = PostgresDb | CaixaTx;
export type TotaisCaixa = { totalDinheiroCentavos: number; totalPixCentavos: number; totalCartaoCentavos: number; totalRecebidoCentavos: number; totalVendidoCentavos: number; totalPendenteSessaoCentavos: number; comandasPendentes: number; totalSangriasCentavos: number; dinheiroFisicoEsperadoCentavos: number; };

export class ErroCaixaFechado extends Error {
  readonly code = "CAIXA_FECHADO";
  constructor(message = "Caixa fechado. Abra o caixa para registrar operações.") { super(message); }
}

function somarCentavos(atual: number, parcela: number) {
  const total = atual + parcela;
  if (!Number.isSafeInteger(parcela) || parcela < 0 || !Number.isSafeInteger(total)) throw new RangeError("Total do caixa excede centavos inteiros seguros.");
  return total;
}

function saldosFifo(lancamentos: Array<{ id: number; tipo: "debito" | "credito"; valorCentavos: number; estornaLancamentoId: number | null }>) {
  const ordenados = [...lancamentos].sort((a, b) => a.id - b.id);
  const estornados = new Set(ordenados.flatMap((item) => item.estornaLancamentoId == null ? [] : [item.estornaLancamentoId]));
  const estornos = new Set(ordenados.filter((item) => item.estornaLancamentoId != null).map((item) => item.id));
  const saldos = new Map<number, number>();
  const fila: number[] = [];
  for (const item of ordenados) {
    if (estornados.has(item.id) || estornos.has(item.id)) continue;
    if (item.tipo === "debito") { saldos.set(item.id, item.valorCentavos); fila.push(item.id); continue; }
    let restante = item.valorCentavos;
    while (restante > 0 && fila.length) {
      const id = fila[0]; const saldo = saldos.get(id) ?? 0; const abatimento = Math.min(saldo, restante);
      saldos.set(id, saldo - abatimento); restante -= abatimento;
      if ((saldos.get(id) ?? 0) === 0) fila.shift();
    }
  }
  return saldos;
}

export async function obterResumoOperacionalCaixa(sessao: CaixaSessao, conexao: Conexao = obterDbPostgres()): Promise<TotaisCaixa> {
  const parcelas = await conexao.select({ formaPagamento: recebimentoParcela.formaPagamento, valorCentavos: recebimentoParcela.valorCentavos }).from(recebimentoParcela).innerJoin(recebimento, eq(recebimento.id, recebimentoParcela.recebimentoId)).where(and(eq(recebimento.caixaId, sessao.id), eq(recebimento.status, "confirmado")));
  let totalDinheiroCentavos = 0; let totalPixCentavos = 0; let totalCartaoCentavos = 0;
  for (const parcela of parcelas) {
    if (parcela.formaPagamento === "dinheiro") totalDinheiroCentavos = somarCentavos(totalDinheiroCentavos, parcela.valorCentavos);
    else if (parcela.formaPagamento === "pix") totalPixCentavos = somarCentavos(totalPixCentavos, parcela.valorCentavos);
    else if (parcela.formaPagamento === "cartao") totalCartaoCentavos = somarCentavos(totalCartaoCentavos, parcela.valorCentavos);
  }
  const consumosSessao = await conexao.select().from(consumo).where(eq(consumo.caixaId, sessao.id));
  const consumosAtivos = consumosSessao.filter((item) => item.status !== "estornado");
  const totalVendidoCentavos = consumosAtivos.reduce((total, item) => somarCentavos(total, item.totalFinalCentavos), 0);
  const idsConsumo = consumosAtivos.map((item) => item.id);
  const itens = idsConsumo.length ? await conexao.select().from(consumoItem).where(inArray(consumoItem.consumoId, idsConsumo)) : [];
  const idsItem = itens.map((item) => item.id);
  const rateiosSessao = idsItem.length ? (await conexao.select().from(rateio).where(inArray(rateio.consumoItemId, idsItem))).filter((item) => item.destino === "comanda" && item.comandaId && item.comandaLancamentoId) : [];
  const lancamentos = await conexao.select().from(comandaLancamento);
  const porComanda = new Map<number, typeof lancamentos>();
  for (const item of lancamentos) porComanda.set(item.comandaId, [...(porComanda.get(item.comandaId) ?? []), item]);
  const saldosPorComanda = new Map<number, Map<number, number>>();
  for (const [comandaId, itensComanda] of porComanda) saldosPorComanda.set(comandaId, saldosFifo(itensComanda));
  let totalPendenteSessaoCentavos = 0; const comandasComSaldo = new Set<number>();
  for (const parte of rateiosSessao) {
    const saldo = saldosPorComanda.get(parte.comandaId!)?.get(parte.comandaLancamentoId!) ?? 0;
    totalPendenteSessaoCentavos = somarCentavos(totalPendenteSessaoCentavos, saldo);
    if (saldo > 0) comandasComSaldo.add(parte.comandaId!);
  }
  const totalRecebidoCentavos = somarCentavos(somarCentavos(totalDinheiroCentavos, totalPixCentavos), totalCartaoCentavos);
  const sangrias = await conexao.select({ valorCentavos: sangriaCaixa.valorCentavos }).from(sangriaCaixa).where(eq(sangriaCaixa.caixaId, sessao.id));
  const totalSangriasCentavos = sangrias.reduce((total, sangria) => somarCentavos(total, sangria.valorCentavos), 0);
  const dinheiroAntesDasSangrias = somarCentavos(sessao.fundoInicialCentavos, totalDinheiroCentavos);
  const dinheiroFisicoEsperadoCentavos = dinheiroAntesDasSangrias - totalSangriasCentavos;
  return { totalDinheiroCentavos, totalPixCentavos, totalCartaoCentavos, totalRecebidoCentavos, totalVendidoCentavos, totalPendenteSessaoCentavos, comandasPendentes: comandasComSaldo.size, totalSangriasCentavos, dinheiroFisicoEsperadoCentavos };
}

export const obterTotaisCaixa = obterResumoOperacionalCaixa;

export async function obterCaixaAtual(conexao: Conexao = obterDbPostgres(), agora = new Date()) {
  const hoje = dataOperacional(agora);
  const sessoesHoje = await conexao.select().from(caixaSessao).where(eq(caixaSessao.dataOperacional, hoje));
  const sessaoHoje = sessoesHoje.find((sessao) => sessao.status !== "cancelado");
  const [sessaoAberta] = await conexao.select().from(caixaSessao).where(eq(caixaSessao.status, "aberto")).limit(1);
  const sessao = sessaoAberta ?? sessaoHoje;
  return sessao ? { sessao, totais: await obterResumoOperacionalCaixa(sessao, conexao), dataOperacionalHoje: hoje, caixaAnteriorAberto: sessao.status === "aberto" && sessao.dataOperacional !== hoje } : null;
}

export async function exigirCaixaAberto(tx: CaixaTx, agora = new Date()): Promise<CaixaSessao> {
  const hoje = dataOperacional(agora);
  const sessoesHoje = await tx.select().from(caixaSessao).where(eq(caixaSessao.dataOperacional, hoje));
  const sessaoHoje = sessoesHoje.find((sessao) => sessao.status === "aberto");
  if (sessaoHoje?.status === "aberto") return sessaoHoje;
  const [anterior] = await tx.select().from(caixaSessao).where(eq(caixaSessao.status, "aberto")).limit(1);
  if (anterior) throw new ErroCaixaFechado(`Feche o caixa anterior (${anterior.dataOperacional}) antes de registrar novas operações.`);
  throw new ErroCaixaFechado();
}

export async function abrirCaixa(fundoInicialCentavos: number, conexao: PostgresDb = obterDbPostgres(), agora = new Date()): Promise<CaixaSessao> {
  if (!Number.isSafeInteger(fundoInicialCentavos) || fundoInicialCentavos < 0) throw new RangeError("Fundo inicial deve ser centavos inteiros não negativos.");
  const hoje = dataOperacional(agora);
  return conexao.transaction(async (tx) => {
    const existentes = await tx.select().from(caixaSessao).where(eq(caixaSessao.dataOperacional, hoje));
    const existente = existentes.find((sessao) => sessao.status !== "cancelado");
    if (existente) throw new Error(`Já existe caixa para ${hoje}.`);
    const [anterior] = await tx.select().from(caixaSessao).where(eq(caixaSessao.status, "aberto")).limit(1);
    if (anterior) throw new ErroCaixaFechado(`Feche o caixa anterior (${anterior.dataOperacional}) antes de abrir um novo.`);
    const [sessao] = await tx.insert(caixaSessao).values({ dataOperacional: hoje, fundoInicialCentavos, status: "aberto", abertaAt: agora }).returning();
    return sessao;
  });
}

export async function registrarSangria(input: { caixaId: number; valorCentavos: number; motivo: string }, conexao: PostgresDb = obterDbPostgres(), agora = new Date()) {
  if (!Number.isSafeInteger(input.caixaId) || input.caixaId <= 0) throw new RangeError("ID do caixa inválido.");
  if (!Number.isSafeInteger(input.valorCentavos) || input.valorCentavos <= 0) throw new RangeError("Valor da sangria deve ser positivo em centavos.");
  const motivo = input.motivo?.trim();
  if (!motivo) throw new RangeError("Motivo da sangria é obrigatório.");
  return conexao.transaction(async (tx) => {
    const [aberto] = await tx.select().from(caixaSessao).where(and(eq(caixaSessao.id, input.caixaId), eq(caixaSessao.status, "aberto"))).limit(1);
    if (!aberto) throw new ErroCaixaFechado("Este caixa não está aberto para registrar sangria.");
    const totais = await obterResumoOperacionalCaixa(aberto, tx);
    if (input.valorCentavos > totais.dinheiroFisicoEsperadoCentavos) throw new RangeError("A sangria não pode ser maior que o dinheiro físico disponível no caixa.");
    const [sangria] = await tx.insert(sangriaCaixa).values({ caixaId: aberto.id, valorCentavos: input.valorCentavos, motivo, createdAt: agora }).returning();
    return sangria;
  });
}

export async function fecharCaixa(caixaId: number, conexao: PostgresDb = obterDbPostgres(), agora = new Date(), valorRetiradoCentavos = 0): Promise<CaixaSessao> {
  if (!Number.isSafeInteger(caixaId) || caixaId <= 0) throw new RangeError("ID do caixa inválido.");
  if (!Number.isSafeInteger(valorRetiradoCentavos) || valorRetiradoCentavos < 0 || valorRetiradoCentavos % 100 !== 0) throw new RangeError("Valor retirado deve ser um valor inteiro em reais.");
  return conexao.transaction(async (tx) => {
    const [aberto] = await tx.select().from(caixaSessao).where(and(eq(caixaSessao.id, caixaId), eq(caixaSessao.status, "aberto"))).limit(1);
    if (!aberto) throw new ErroCaixaFechado("Este caixa não está aberto para fechamento. Atualize a página antes de continuar.");
    const totais = await obterResumoOperacionalCaixa(aberto, tx);
    const valorEsperadoDinheiroCentavos = totais.dinheiroFisicoEsperadoCentavos;
    if (valorRetiradoCentavos > valorEsperadoDinheiroCentavos) throw new RangeError("O valor retirado não pode ser maior que o dinheiro esperado no caixa.");
    const valorContadoCentavos = valorEsperadoDinheiroCentavos - valorRetiradoCentavos;
    const [fechado] = await tx.update(caixaSessao).set({ status: "fechado", totalDinheiroCentavos: totais.totalDinheiroCentavos, totalPixCentavos: totais.totalPixCentavos, totalCartaoCentavos: totais.totalCartaoCentavos, valorEsperadoDinheiroCentavos, valorContadoCentavos, diferencaCentavos: -valorRetiradoCentavos, observacaoFechamento: null, fechadaAt: agora, fechamentoCanceladoAt: null }).where(and(eq(caixaSessao.id, aberto.id), eq(caixaSessao.status, "aberto"))).returning();
    if (!fechado) throw new ErroCaixaFechado();
    return fechado;
  });
}

export async function cancelarAberturaCaixa(caixaId: number, conexao: PostgresDb = obterDbPostgres(), agora = new Date()): Promise<CaixaSessao> {
  if (!Number.isSafeInteger(caixaId) || caixaId <= 0) throw new RangeError("ID do caixa inválido.");
  return conexao.transaction(async (tx) => {
    const [sessao] = await tx.select().from(caixaSessao).where(and(eq(caixaSessao.id, caixaId), eq(caixaSessao.status, "aberto"))).limit(1);
    if (!sessao) throw new ErroCaixaFechado("Esta abertura não está disponível para cancelamento.");
    const [temConsumo, temRecebimento, temSangria] = await Promise.all([
      tx.select({ id: consumo.id }).from(consumo).where(eq(consumo.caixaId, caixaId)).limit(1),
      tx.select({ id: recebimento.id }).from(recebimento).where(eq(recebimento.caixaId, caixaId)).limit(1),
      tx.select({ id: sangriaCaixa.id }).from(sangriaCaixa).where(eq(sangriaCaixa.caixaId, caixaId)).limit(1),
    ]);
    if (temConsumo.length || temRecebimento.length || temSangria.length) throw new Error("Não é possível cancelar a abertura depois de registrar movimentações no caixa.");
    const [cancelada] = await tx.update(caixaSessao).set({ status: "cancelado", canceladaAt: agora }).where(and(eq(caixaSessao.id, caixaId), eq(caixaSessao.status, "aberto"))).returning();
    if (!cancelada) throw new ErroCaixaFechado("A abertura foi alterada por outra operação. Atualize a página.");
    return cancelada;
  });
}

export async function cancelarFechamentoCaixa(caixaId: number, conexao: PostgresDb = obterDbPostgres(), agora = new Date()): Promise<CaixaSessao> {
  if (!Number.isSafeInteger(caixaId) || caixaId <= 0) throw new RangeError("ID do caixa inválido.");
  return conexao.transaction(async (tx) => {
    const [sessao] = await tx.select().from(caixaSessao).where(and(eq(caixaSessao.id, caixaId), eq(caixaSessao.status, "fechado"))).limit(1);
    if (!sessao) throw new Error("Este fechamento não está disponível para cancelamento.");
    const outroAberto = await tx.select({ id: caixaSessao.id }).from(caixaSessao).where(eq(caixaSessao.status, "aberto")).limit(1);
    if (outroAberto.length) throw new Error("Não é possível cancelar o fechamento: existe outro caixa aberto.");
    const [reaberta] = await tx.update(caixaSessao).set({ status: "aberto", fechamentoCanceladoAt: agora }).where(and(eq(caixaSessao.id, caixaId), eq(caixaSessao.status, "fechado"))).returning();
    if (!reaberta) throw new Error("O fechamento foi alterado por outra operação. Atualize a página.");
    return reaberta;
  });
}
