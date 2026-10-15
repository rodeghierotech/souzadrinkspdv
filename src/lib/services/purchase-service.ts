import { eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import { compraEstoque, compraEstoqueItem } from "../../db/schema.postgres";
import { registrarEntrada, type EstoqueTx } from "./inventory-service";

export type CompraInput = {
  idempotencyKey: string;
  data: string;
  custoTotalCentavos: number;
  observacao?: string;
  itens: { produtoId: number; apresentacaoId: number; quantidade: number }[];
};

export class ErroConflitoIdempotencia extends Error {
  readonly code = "IDEMPOTENCY_CONFLICT";
  constructor() { super("IDEMPOTENCY_CONFLICT: esta chave já foi usada com outros dados de compra."); }
}

function normalizarCompra(input: CompraInput) {
  if (!input || typeof input.idempotencyKey !== "string" || !input.idempotencyKey.trim()) throw new Error("Chave de idempotência da compra é obrigatória.");
  const idempotencyKey = input.idempotencyKey.trim();
  const timestamp = typeof input.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.data) ? Date.parse(`${input.data}T00:00:00.000Z`) : Number.NaN;
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== input.data) throw new Error("Data de compra inválida.");
  if (!Number.isSafeInteger(input.custoTotalCentavos) || input.custoTotalCentavos <= 0) throw new Error("Custo total da compra deve ser positivo em centavos.");
  if (!Array.isArray(input.itens) || !input.itens.length) throw new Error("Compra exige ao menos um item.");
  for (const item of input.itens) {
    if (!item || !Number.isSafeInteger(item.produtoId) || item.produtoId <= 0 || !Number.isSafeInteger(item.apresentacaoId) || item.apresentacaoId <= 0 || !Number.isSafeInteger(item.quantidade) || item.quantidade <= 0) throw new Error("Item da compra exige produto, apresentação e quantidade inteiros positivos.");
  }
  if (input.observacao !== undefined && typeof input.observacao !== "string") throw new Error("Observação da compra inválida.");
  const observacao = input.observacao?.trim() || null;
  const itensCanonicos = [...input.itens].sort((a, b) => a.produtoId - b.produtoId || a.apresentacaoId - b.apresentacaoId || a.quantidade - b.quantidade);
  const requestFingerprint = createHash("sha256").update(JSON.stringify({ data: input.data, custoTotalCentavos: input.custoTotalCentavos, observacao, itens: itensCanonicos })).digest("hex");
  return { idempotencyKey, data: input.data, custoTotalCentavos: input.custoTotalCentavos, observacao, itens: input.itens, requestFingerprint };
}

export async function registrarCompra(input: CompraInput, tx: EstoqueTx) {
  const pedido = normalizarCompra(input);
  const [existente] = await tx.select().from(compraEstoque).where(eq(compraEstoque.idempotencyKey, pedido.idempotencyKey)).limit(1);
  if (existente) {
    if (existente.requestFingerprint !== pedido.requestFingerprint) throw new ErroConflitoIdempotencia();
    return { ...existente, itens: await tx.select().from(compraEstoqueItem).where(eq(compraEstoqueItem.compraId, existente.id)) };
  }
  const [compra] = await tx.insert(compraEstoque).values({ idempotencyKey: pedido.idempotencyKey, requestFingerprint: pedido.requestFingerprint, data: pedido.data, custoTotalCentavos: pedido.custoTotalCentavos, observacao: pedido.observacao }).returning();
  const itens = [];
  for (const item of pedido.itens) {
    const entrada = await registrarEntrada({ ...item, tipo: "compra", origemTipo: "compra_estoque", origemId: compra.id }, tx);
    const [registro] = await tx.insert(compraEstoqueItem).values({ compraId: compra.id, produtoId: item.produtoId, apresentacaoId: item.apresentacaoId, quantidade: item.quantidade, quantidadeBase: entrada.quantidadeBase }).returning();
    itens.push(registro);
  }
  return { ...compra, itens };
}
