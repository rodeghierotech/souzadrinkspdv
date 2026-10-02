import { and, eq, inArray } from "drizzle-orm";
import { db, type DB } from "../../db";
import { movimentoEstoque, produto, produtoApresentacao, type TipoMovimentoEstoque, type TipoSaldoEstoque } from "../../db/schema";
import { converterApresentacao, type PlanoEstoque } from "../domain/inventory";

export type EstoqueTx = Parameters<Parameters<DB["transaction"]>[0]>[0];
type Conexao = DB | EstoqueTx;
export type SaldoEstoque = { unidadesFechadas: number; volumeAbertoMl: number };
export type MovimentoInput = {
  produtoId: number;
  tipoSaldo: TipoSaldoEstoque;
  quantidadeBase: number;
  tipoMovimento: TipoMovimentoEstoque;
  origemTipo?: string | null;
  origemId?: number | null;
  observacao?: string | null;
};
export type EntradaInput = {
  produtoId: number;
  apresentacaoId: number;
  quantidade: number;
  tipo: "saldo_inicial" | "compra";
  origemTipo?: string;
  origemId?: number;
  observacao?: string;
};
export type AjusteInput = {
  produtoId: number;
  tipoSaldo: TipoSaldoEstoque;
  quantidadeBase: number;
  motivo: string;
};

function conexao(tx: Conexao): DB { return tx as DB; }
function inteiroPositivo(n: number, campo: string) {
  if (!Number.isSafeInteger(n) || n <= 0) throw new RangeError(`${campo} deve ser inteiro positivo.`);
}
function inteiroNaoZero(n: number, campo: string) {
  if (!Number.isSafeInteger(n) || n === 0) throw new RangeError(`${campo} deve ser inteiro seguro não zero.`);
}

export function obterSaldos(produtoIds: number[], tx: Conexao = db): Record<number, SaldoEstoque> {
  const ids = [...new Set(produtoIds)];
  const saldos: Record<number, SaldoEstoque> = Object.fromEntries(ids.map((id) => [id, { unidadesFechadas: 0, volumeAbertoMl: 0 }]));
  if (!ids.length) return saldos;
  const movimentos = conexao(tx).select({ produtoId: movimentoEstoque.produtoId, tipoSaldo: movimentoEstoque.tipoSaldo, quantidadeBase: movimentoEstoque.quantidadeBase })
    .from(movimentoEstoque).where(inArray(movimentoEstoque.produtoId, ids)).all();
  for (const item of movimentos) {
    const saldo = saldos[item.produtoId];
    const chave = item.tipoSaldo === "unidades_fechadas" ? "unidadesFechadas" : "volumeAbertoMl";
    const total = saldo[chave] + item.quantidadeBase;
    if (!Number.isSafeInteger(total)) throw new RangeError("Saldo excede o limite de inteiro seguro.");
    saldo[chave] = total;
  }
  return saldos;
}

export function registrarMovimentos(movimentos: MovimentoInput[] | PlanoEstoque, tx: Conexao) {
  const plano = Array.isArray(movimentos) ? null : movimentos as PlanoEstoque;
  if (plano?.confirmacoes.length) throw new Error("Confirmações de estoque pendentes.");
  const lista: MovimentoInput[] = Array.isArray(movimentos) ? movimentos : (movimentos as PlanoEstoque).movimentos;
  for (const movimento of lista) {
    inteiroPositivo(movimento.produtoId, "Produto");
    inteiroNaoZero(movimento.quantidadeBase, "Quantidade");
    if (!["unidades_fechadas", "volume_aberto_ml"].includes(movimento.tipoSaldo)) throw new RangeError("Tipo de saldo inválido.");
  }
  if (!lista.length) return [];
  const saldos = obterSaldos(lista.map((item) => item.produtoId), tx);
  for (const item of lista) {
    const saldo = saldos[item.produtoId];
    const chave = item.tipoSaldo === "unidades_fechadas" ? "unidadesFechadas" : "volumeAbertoMl";
    const proximo = saldo[chave] + item.quantidadeBase;
    if (!Number.isSafeInteger(proximo)) throw new RangeError("Saldo agregado excede o limite de inteiro seguro.");
    saldo[chave] = proximo;
  }
  return conexao(tx).insert(movimentoEstoque).values(lista.map((item) => ({
    produtoId: item.produtoId,
    tipoSaldo: item.tipoSaldo,
    quantidadeBase: item.quantidadeBase,
    tipoMovimento: item.tipoMovimento,
    origemTipo: item.origemTipo ?? null,
    origemId: item.origemId ?? null,
    observacao: item.observacao ?? null,
  }))).returning().all();
}

export function registrarEntrada(input: EntradaInput, tx: Conexao) {
  inteiroPositivo(input.produtoId, "Produto");
  inteiroPositivo(input.apresentacaoId, "Apresentação");
  inteiroPositivo(input.quantidade, "Quantidade");
  const database = conexao(tx);
  const [produtoEncontrado] = database.select().from(produto).where(eq(produto.id, input.produtoId)).limit(1).all();
  if (!produtoEncontrado || produtoEncontrado.tipoEstoque === "sem_controle" || produtoEncontrado.tipoEstoque === "preparado") throw new Error("Produto sem controle direto de estoque.");
  const [apresentacao] = database.select().from(produtoApresentacao).where(and(eq(produtoApresentacao.id, input.apresentacaoId), eq(produtoApresentacao.produtoId, input.produtoId))).limit(1).all();
  if (!apresentacao || !apresentacao.ativo) throw new Error("Apresentação ativa não encontrada para o produto.");
  if (produtoEncontrado.tipoEstoque === "unidade" && apresentacao.tipoSaldo !== "unidades_fechadas") throw new Error("Produto por unidade exige apresentação de unidades fechadas.");
  const quantidadeBase = converterApresentacao(apresentacao, input.quantidade);
  const [movimento] = registrarMovimentos([{ produtoId: input.produtoId, tipoSaldo: apresentacao.tipoSaldo, quantidadeBase, tipoMovimento: input.tipo, origemTipo: input.origemTipo, origemId: input.origemId, observacao: input.observacao }], tx);
  return { movimento, quantidadeBase, apresentacao };
}

export function registrarAjuste(input: AjusteInput, tx: Conexao) {
  if (!input.motivo?.trim()) throw new Error("Motivo do ajuste é obrigatório.");
  inteiroNaoZero(input.quantidadeBase, "Quantidade do ajuste");
  const [item] = conexao(tx).select().from(produto).where(eq(produto.id, input.produtoId)).limit(1).all();
  if (!item || !["unidade", "liquido"].includes(item.tipoEstoque)) throw new Error("Produto sem controle direto de estoque.");
  if (item.tipoEstoque === "unidade" && input.tipoSaldo !== "unidades_fechadas") throw new Error("Produto por unidade não tem volume aberto.");
  return registrarMovimentos([{ produtoId: input.produtoId, tipoSaldo: input.tipoSaldo, quantidadeBase: input.quantidadeBase, tipoMovimento: "ajuste", observacao: input.motivo.trim() }], tx)[0];
}

export function registrarTransferenciaParaAberto(produtoId: number, quantidadeEmbalagens: number, tx: Conexao) {
  inteiroPositivo(produtoId, "Produto");
  inteiroPositivo(quantidadeEmbalagens, "Quantidade de embalagens");
  const [item] = conexao(tx).select().from(produto).where(eq(produto.id, produtoId)).limit(1).all();
  if (!item || item.tipoEstoque !== "liquido" || !item.conteudoEmbalagemMl) throw new Error("Produto líquido com volume de embalagem é obrigatório.");
  const saldo = obterSaldos([produtoId], tx)[produtoId];
  if (saldo.unidadesFechadas < quantidadeEmbalagens) throw new Error("Unidades fechadas insuficientes.");
  const volume = quantidadeEmbalagens * item.conteudoEmbalagemMl;
  if (!Number.isSafeInteger(volume)) throw new RangeError("Volume excede o limite de inteiro seguro.");
  return registrarMovimentos([
    { produtoId, tipoSaldo: "unidades_fechadas", quantidadeBase: -quantidadeEmbalagens, tipoMovimento: "abertura_embalagem" },
    { produtoId, tipoSaldo: "volume_aberto_ml", quantidadeBase: volume, tipoMovimento: "abertura_embalagem" },
  ], tx);
}
