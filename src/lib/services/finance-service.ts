import { and, eq, gte, lt } from "drizzle-orm";
import { db, type DB } from "../../db";
import { caixaSessao, comandaLancamento, compraEstoque, despesa, recebimento } from "../../db/schema";

export type DespesaInput = { descricao: string; categoria: string; valorCentavos: number; data: string };

function validarAnoMes(anoMes: string) {
  if (typeof anoMes !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(anoMes)) throw new Error("Mês inválido; use AAAA-MM.");
  const [ano, mes] = anoMes.split("-").map(Number);
  if (ano < 1000 || ano > 9998) throw new Error("Mês inválido; use ano entre 1000 e 9998.");
  const proximoMes = mes === 12 ? `${String(ano + 1).padStart(4, "0")}-01` : `${anoMes.slice(0, 4)}-${String(mes + 1).padStart(2, "0")}`;
  return { inicio: `${anoMes}-01`, fim: `${proximoMes}-01` };
}

function validarData(data: string) {
  const timestamp = typeof data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data) ? Date.parse(`${data}T00:00:00.000Z`) : Number.NaN;
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== data) throw new Error("Data da despesa inválida.");
}

function validarDespesa(input: DespesaInput): DespesaInput {
  if (!input || typeof input.descricao !== "string" || !input.descricao.trim()) throw new Error("Descrição da despesa é obrigatória.");
  if (typeof input.categoria !== "string" || !input.categoria.trim()) throw new Error("Categoria da despesa é obrigatória.");
  if (!Number.isSafeInteger(input.valorCentavos) || input.valorCentavos <= 0) throw new RangeError("Valor da despesa deve ser positivo em centavos inteiros seguros.");
  validarData(input.data);
  return { descricao: input.descricao.trim(), categoria: input.categoria.trim(), valorCentavos: input.valorCentavos, data: input.data };
}

function somar(atual: number, parcela: number) {
  const total = atual + parcela;
  if (!Number.isSafeInteger(parcela) || !Number.isSafeInteger(total)) throw new RangeError("Total financeiro excede centavos inteiros seguros.");
  return total;
}

export function listarDespesas(anoMes: string, conexao: DB = db) {
  const { inicio, fim } = validarAnoMes(anoMes);
  return conexao.select().from(despesa).where(and(gte(despesa.data, inicio), lt(despesa.data, fim))).orderBy(despesa.data).all();
}

export function criarDespesa(input: DespesaInput, conexao: DB = db) {
  const [registro] = conexao.insert(despesa).values(validarDespesa(input)).returning().all();
  return registro;
}

export function atualizarDespesa(id: number, input: DespesaInput, conexao: DB = db) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Despesa inválida.");
  const [registro] = conexao.update(despesa).set(validarDespesa(input)).where(eq(despesa.id, id)).returning().all();
  if (!registro) throw new Error("Despesa não encontrada.");
  return registro;
}

export function excluirDespesa(id: number, conexao: DB = db) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Despesa inválida.");
  const [registro] = conexao.delete(despesa).where(eq(despesa.id, id)).returning().all();
  if (!registro) throw new Error("Despesa não encontrada.");
  return registro;
}

export function obterResumoMensal(anoMes: string, conexao: DB = db) {
  const { inicio, fim } = validarAnoMes(anoMes);
  const receitas = conexao.select({ valorCentavos: recebimento.totalCentavos })
    .from(recebimento).innerJoin(caixaSessao, eq(caixaSessao.id, recebimento.caixaId))
    .where(and(eq(recebimento.status, "confirmado"), gte(caixaSessao.dataOperacional, inicio), lt(caixaSessao.dataOperacional, fim))).all();
  const gastos = listarDespesas(anoMes, conexao);
  const compras = conexao.select().from(compraEstoque).where(and(gte(compraEstoque.data, inicio), lt(compraEstoque.data, fim))).all();
  const lancamentos = conexao.select({ comandaId: comandaLancamento.comandaId, tipo: comandaLancamento.tipo, valorCentavos: comandaLancamento.valorCentavos }).from(comandaLancamento).all();
  const totalRecebidoCentavos = receitas.reduce((total, linha) => somar(total, linha.valorCentavos), 0);
  const despesasCentavos = gastos.reduce((total, linha) => somar(total, linha.valorCentavos), 0);
  const comprasCentavos = compras.reduce((total, linha) => somar(total, linha.custoTotalCentavos), 0);
  const resultadoCentavos = somar(somar(totalRecebidoCentavos, -despesasCentavos), -comprasCentavos);
  const saldos = new Map<number, number>();
  for (const linha of lancamentos) saldos.set(linha.comandaId, somar(saldos.get(linha.comandaId) ?? 0, linha.tipo === "debito" ? linha.valorCentavos : -linha.valorCentavos));
  const pendenteComandasCentavos = [...saldos.values()].reduce((total, saldo) => somar(total, Math.max(0, saldo)), 0);
  return { anoMes, totalRecebidoCentavos, despesasCentavos, comprasCentavos, resultadoCentavos, pendenteComandasCentavos, despesas: gastos, compras };
}
