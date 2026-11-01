import { and, eq, inArray, sql } from "drizzle-orm";
import { obterDbPostgres, type PostgresDb, type PostgresTransaction } from "../../db/postgres";
import { movimentoEstoque, produto, produtoApresentacao, type TipoMovimentoEstoque, type TipoSaldoEstoque } from "../../db/schema.postgres";
import { converterApresentacao, type PlanoEstoque } from "../domain/inventory";

export type EstoqueTx = PostgresTransaction;
type Conexao = PostgresDb | EstoqueTx;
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
export type ContagemInput = Omit<AjusteInput, "quantidadeBase"> & { quantidadeContada: number };

function conexao(tx: Conexao): Conexao { return tx; }
function inteiroPositivo(n: number, campo: string) {
  if (!Number.isSafeInteger(n) || n <= 0) throw new RangeError(`${campo} deve ser inteiro positivo.`);
}
function inteiroNaoZero(n: number, campo: string) {
  if (!Number.isSafeInteger(n) || n === 0) throw new RangeError(`${campo} deve ser inteiro seguro não zero.`);
}

export async function obterSaldos(produtoIds: number[], tx: Conexao = obterDbPostgres()): Promise<Record<number, SaldoEstoque>> {
  const ids = [...new Set(produtoIds)];
  const saldos: Record<number, SaldoEstoque> = Object.fromEntries(ids.map((id) => [id, { unidadesFechadas: 0, volumeAbertoMl: 0 }]));
  if (!ids.length) return saldos;
  const movimentos = await conexao(tx).select({
    produtoId: movimentoEstoque.produtoId,
    tipoSaldo: movimentoEstoque.tipoSaldo,
    quantidadeBase: sql<string>`sum(${movimentoEstoque.quantidadeBase})`,
  }).from(movimentoEstoque).where(inArray(movimentoEstoque.produtoId, ids))
    .groupBy(movimentoEstoque.produtoId, movimentoEstoque.tipoSaldo);
  for (const item of movimentos) {
    const saldo = saldos[item.produtoId];
    const chave = item.tipoSaldo === "unidades_fechadas" ? "unidadesFechadas" : "volumeAbertoMl";
    const quantidadeBase = Number(item.quantidadeBase);
    if (!Number.isSafeInteger(quantidadeBase)) throw new RangeError("Saldo agregado excede o limite de inteiro seguro.");
    const total = saldo[chave] + quantidadeBase;
    if (!Number.isSafeInteger(total)) throw new RangeError("Saldo excede o limite de inteiro seguro.");
    saldo[chave] = total;
  }
  return saldos;
}

export async function registrarMovimentos(movimentos: MovimentoInput[] | PlanoEstoque, tx: Conexao) {
  const plano = Array.isArray(movimentos) ? null : movimentos as PlanoEstoque;
  if (plano?.confirmacoes.length) throw new Error("Confirmações de estoque pendentes.");
  const lista: MovimentoInput[] = Array.isArray(movimentos) ? movimentos : (movimentos as PlanoEstoque).movimentos;
  for (const movimento of lista) {
    inteiroPositivo(movimento.produtoId, "Produto");
    inteiroNaoZero(movimento.quantidadeBase, "Quantidade");
    if (!['unidades_fechadas', 'volume_aberto_ml'].includes(movimento.tipoSaldo)) throw new RangeError("Tipo de saldo inválido.");
  }
  if (!lista.length) return [];
  const saldos = await obterSaldos(lista.map((item) => item.produtoId), tx);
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
  }))).returning();
}

export async function registrarEntrada(input: EntradaInput, tx: Conexao) {
  inteiroPositivo(input.produtoId, "Produto");
  inteiroPositivo(input.apresentacaoId, "Apresentação");
  inteiroPositivo(input.quantidade, "Quantidade");
  const database = conexao(tx);
  const [produtoEncontrado] = await database.select().from(produto).where(eq(produto.id, input.produtoId)).limit(1);
  if (!produtoEncontrado || produtoEncontrado.tipoEstoque === "sem_controle" || produtoEncontrado.tipoEstoque === "preparado") throw new Error("Produto sem controle direto de estoque.");
  const [apresentacao] = await database.select().from(produtoApresentacao).where(and(eq(produtoApresentacao.id, input.apresentacaoId), eq(produtoApresentacao.produtoId, input.produtoId))).limit(1);
  if (!apresentacao || !apresentacao.ativo) throw new Error("Apresentação ativa não encontrada para o produto.");
  if (produtoEncontrado.tipoEstoque === "unidade" && apresentacao.tipoSaldo !== "unidades_fechadas") throw new Error("Produto por unidade exige apresentação de unidades fechadas.");
  const quantidadeBase = converterApresentacao(apresentacao, input.quantidade);
  const [movimento] = await registrarMovimentos([{ produtoId: input.produtoId, tipoSaldo: apresentacao.tipoSaldo, quantidadeBase, tipoMovimento: input.tipo, origemTipo: input.origemTipo, origemId: input.origemId, observacao: input.observacao }], tx);
  return { movimento, quantidadeBase, apresentacao };
}

export async function registrarAjuste(input: AjusteInput, tx: Conexao) {
  if (!input.motivo?.trim()) throw new Error("Motivo do ajuste é obrigatório.");
  inteiroNaoZero(input.quantidadeBase, "Quantidade do ajuste");
  const [item] = await conexao(tx).select().from(produto).where(eq(produto.id, input.produtoId)).limit(1);
  if (!item || !["unidade", "liquido"].includes(item.tipoEstoque)) throw new Error("Produto sem controle direto de estoque.");
  if (item.tipoEstoque === "unidade" && input.tipoSaldo !== "unidades_fechadas") throw new Error("Produto por unidade não tem volume aberto.");
  return (await registrarMovimentos([{ produtoId: input.produtoId, tipoSaldo: input.tipoSaldo, quantidadeBase: input.quantidadeBase, tipoMovimento: "ajuste", observacao: input.motivo.trim() }], tx))[0];
}

export async function registrarContagem(input: ContagemInput, tx: EstoqueTx) {
  inteiroPositivo(input.produtoId, "Produto");
  if (!Number.isSafeInteger(input.quantidadeContada) || input.quantidadeContada < 0) throw new RangeError("Quantidade contada deve ser inteiro não negativo.");
  if (!input.motivo?.trim()) throw new Error("Motivo da contagem é obrigatório.");
  const [item] = await conexao(tx).select().from(produto).where(eq(produto.id, input.produtoId)).limit(1);
  if (!item || !["unidade", "liquido"].includes(item.tipoEstoque)) throw new Error("Produto sem controle direto de estoque.");
  if (!['unidades_fechadas', 'volume_aberto_ml'].includes(input.tipoSaldo)) throw new Error("Tipo de saldo inválido.");
  if (item.tipoEstoque === "unidade" && input.tipoSaldo !== "unidades_fechadas") throw new Error("Produto por unidade não tem volume aberto.");
  const saldo = (await obterSaldos([input.produtoId], tx))[input.produtoId];
  const atual = input.tipoSaldo === "volume_aberto_ml" ? saldo.volumeAbertoMl : saldo.unidadesFechadas;
  const quantidadeBase = input.quantidadeContada - atual;
  if (!Number.isSafeInteger(quantidadeBase)) throw new RangeError("Diferença da contagem excede o limite de inteiro seguro.");
  if (quantidadeBase === 0) return null;
  return registrarAjuste({ produtoId: input.produtoId, tipoSaldo: input.tipoSaldo, quantidadeBase, motivo: `Contagem: ${input.motivo.trim()} (contado: ${input.quantidadeContada})` }, tx);
}

export async function registrarTransferenciaParaAberto(produtoId: number, quantidadeEmbalagens: number, tx: Conexao) {
  inteiroPositivo(produtoId, "Produto");
  inteiroPositivo(quantidadeEmbalagens, "Quantidade de embalagens");
  const [item] = await conexao(tx).select().from(produto).where(eq(produto.id, produtoId)).limit(1);
  if (!item || item.tipoEstoque !== "liquido" || !item.conteudoEmbalagemMl) throw new Error("Produto líquido com volume de embalagem é obrigatório.");
  const saldo = (await obterSaldos([produtoId], tx))[produtoId];
  if (saldo.unidadesFechadas < quantidadeEmbalagens) throw new Error("Unidades fechadas insuficientes.");
  const volume = quantidadeEmbalagens * item.conteudoEmbalagemMl;
  if (!Number.isSafeInteger(volume)) throw new RangeError("Volume excede o limite de inteiro seguro.");
  return registrarMovimentos([
    { produtoId, tipoSaldo: "unidades_fechadas", quantidadeBase: -quantidadeEmbalagens, tipoMovimento: "abertura_embalagem" },
    { produtoId, tipoSaldo: "volume_aberto_ml", quantidadeBase: volume, tipoMovimento: "abertura_embalagem" },
  ], tx);
}
