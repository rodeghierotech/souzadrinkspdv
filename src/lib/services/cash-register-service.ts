import { and, eq } from "drizzle-orm";
import { db, type DB } from "../../db";
import { caixaSessao, recebimento, recebimentoParcela, type CaixaSessao } from "../../db/schema";
import { dataOperacional } from "../domain/business-date";

export type CaixaTx = Parameters<Parameters<DB["transaction"]>[0]>[0];
type Conexao = DB | CaixaTx;
export type TotaisCaixa = { totalDinheiroCentavos: number; totalPixCentavos: number; totalCartaoCentavos: number; valorEsperadoDinheiroCentavos: number };

export class ErroCaixaFechado extends Error {
  readonly code = "CAIXA_FECHADO";
  constructor(message = "Caixa fechado. Abra o caixa para registrar operações.") { super(message); }
}

function somarCentavos(atual: number, parcela: number) {
  const total = atual + parcela;
  if (!Number.isSafeInteger(parcela) || parcela < 0 || !Number.isSafeInteger(total)) throw new RangeError("Total do caixa excede centavos inteiros seguros.");
  return total;
}

export function obterTotaisCaixa(sessao: CaixaSessao, conexao: Conexao = db): TotaisCaixa {
  const parcelas = conexao.select({ formaPagamento: recebimentoParcela.formaPagamento, valorCentavos: recebimentoParcela.valorCentavos })
    .from(recebimentoParcela)
    .innerJoin(recebimento, eq(recebimento.id, recebimentoParcela.recebimentoId))
    .where(and(eq(recebimento.caixaId, sessao.id), eq(recebimento.status, "confirmado"))).all();
  let totalDinheiroCentavos = 0;
  let totalPixCentavos = 0;
  let totalCartaoCentavos = 0;
  for (const parcela of parcelas) {
    if (parcela.formaPagamento === "dinheiro") totalDinheiroCentavos = somarCentavos(totalDinheiroCentavos, parcela.valorCentavos);
    else if (parcela.formaPagamento === "pix") totalPixCentavos = somarCentavos(totalPixCentavos, parcela.valorCentavos);
    else if (parcela.formaPagamento === "cartao") totalCartaoCentavos = somarCentavos(totalCartaoCentavos, parcela.valorCentavos);
  }
  return { totalDinheiroCentavos, totalPixCentavos, totalCartaoCentavos, valorEsperadoDinheiroCentavos: somarCentavos(sessao.fundoInicialCentavos, totalDinheiroCentavos) };
}

export function obterCaixaAtual(conexao: Conexao = db, agora = new Date()) {
  const hoje = dataOperacional(agora);
  const [sessaoHoje] = conexao.select().from(caixaSessao).where(eq(caixaSessao.dataOperacional, hoje)).limit(1).all();
  const [sessaoAberta] = conexao.select().from(caixaSessao).where(eq(caixaSessao.status, "aberto")).limit(1).all();
  const sessao = sessaoAberta ?? sessaoHoje;
  return sessao ? { sessao, totais: sessao.status === "fechado" ? {
    totalDinheiroCentavos: sessao.totalDinheiroCentavos,
    totalPixCentavos: sessao.totalPixCentavos,
    totalCartaoCentavos: sessao.totalCartaoCentavos,
    valorEsperadoDinheiroCentavos: sessao.valorEsperadoDinheiroCentavos ?? 0,
  } : obterTotaisCaixa(sessao, conexao), dataOperacionalHoje: hoje, caixaAnteriorAberto: sessao.status === "aberto" && sessao.dataOperacional !== hoje } : null;
}

export function exigirCaixaAberto(tx: CaixaTx, agora = new Date()): CaixaSessao {
  const hoje = dataOperacional(agora);
  const [sessaoHoje] = tx.select().from(caixaSessao).where(eq(caixaSessao.dataOperacional, hoje)).limit(1).all();
  if (sessaoHoje?.status === "aberto") return sessaoHoje;
  const [anterior] = tx.select().from(caixaSessao).where(eq(caixaSessao.status, "aberto")).limit(1).all();
  if (anterior) throw new ErroCaixaFechado(`Feche o caixa anterior (${anterior.dataOperacional}) antes de registrar novas operações.`);
  throw new ErroCaixaFechado();
}

export function abrirCaixa(fundoInicialCentavos: number, conexao: DB = db, agora = new Date()): CaixaSessao {
  if (!Number.isSafeInteger(fundoInicialCentavos) || fundoInicialCentavos < 0) throw new RangeError("Fundo inicial deve ser centavos inteiros não negativos.");
  const hoje = dataOperacional(agora);
  return conexao.transaction((tx) => {
    const [existente] = tx.select().from(caixaSessao).where(eq(caixaSessao.dataOperacional, hoje)).limit(1).all();
    if (existente) throw new Error(`Já existe caixa para ${hoje}.`);
    const [anterior] = tx.select().from(caixaSessao).where(eq(caixaSessao.status, "aberto")).limit(1).all();
    if (anterior) throw new ErroCaixaFechado(`Feche o caixa anterior (${anterior.dataOperacional}) antes de abrir um novo.`);
    const [sessao] = tx.insert(caixaSessao).values({ dataOperacional: hoje, fundoInicialCentavos, status: "aberto", abertaAt: agora }).returning().all();
    return sessao;
  });
}

export function fecharCaixa(caixaId: number, valorContadoCentavos: number, observacao?: string, conexao: DB = db, agora = new Date()): CaixaSessao {
  if (!Number.isSafeInteger(caixaId) || caixaId <= 0) throw new RangeError("ID do caixa inválido.");
  if (!Number.isSafeInteger(valorContadoCentavos) || valorContadoCentavos < 0) throw new RangeError("Valor contado deve ser centavos inteiros não negativos.");
  if (observacao !== undefined && typeof observacao !== "string") throw new Error("Observação de fechamento inválida.");
  return conexao.transaction((tx) => {
    const [aberto] = tx.select().from(caixaSessao).where(and(eq(caixaSessao.id, caixaId), eq(caixaSessao.status, "aberto"))).limit(1).all();
    if (!aberto) throw new ErroCaixaFechado("Este caixa não está aberto para fechamento. Atualize a página antes de continuar.");
    const totais = obterTotaisCaixa(aberto, tx);
    const diferencaCentavos = valorContadoCentavos - totais.valorEsperadoDinheiroCentavos;
    if (!Number.isSafeInteger(diferencaCentavos)) throw new RangeError("Diferença do caixa excede centavos inteiros seguros.");
    const [fechado] = tx.update(caixaSessao).set({ status: "fechado", ...totais, diferencaCentavos, valorContadoCentavos, observacaoFechamento: observacao?.trim() || null, fechadaAt: agora }).where(and(eq(caixaSessao.id, aberto.id), eq(caixaSessao.status, "aberto"))).returning().all();
    if (!fechado) throw new ErroCaixaFechado();
    return fechado;
  });
}
