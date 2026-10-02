import { eq } from "drizzle-orm";
import { compraEstoque, compraEstoqueItem } from "../../db/schema";
import { registrarEntrada, type EstoqueTx } from "./inventory-service";

export type CompraInput = {
  idempotencyKey: string;
  data: string;
  custoTotalCentavos: number;
  observacao?: string;
  itens: { produtoId: number; apresentacaoId: number; quantidade: number }[];
};

export function registrarCompra(input: CompraInput, tx: EstoqueTx) {
  const idempotencyKey = input.idempotencyKey?.trim();
  if (!idempotencyKey) throw new Error("Chave de idempotência da compra é obrigatória.");
  const [existente] = tx.select().from(compraEstoque).where(eq(compraEstoque.idempotencyKey, idempotencyKey)).limit(1).all();
  if (existente) return { ...existente, itens: tx.select().from(compraEstoqueItem).where(eq(compraEstoqueItem.compraId, existente.id)).all() };
  const timestamp = /^\d{4}-\d{2}-\d{2}$/.test(input.data) ? Date.parse(`${input.data}T00:00:00.000Z`) : Number.NaN;
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== input.data) throw new Error("Data de compra inválida.");
  if (!Number.isSafeInteger(input.custoTotalCentavos) || input.custoTotalCentavos <= 0) throw new Error("Custo total da compra deve ser positivo em centavos.");
  if (!input.itens.length) throw new Error("Compra exige ao menos um item.");
  const [compra] = tx.insert(compraEstoque).values({ idempotencyKey, data: input.data, custoTotalCentavos: input.custoTotalCentavos, observacao: input.observacao?.trim() || null }).returning().all();
  const itens = input.itens.map((item) => {
    const entrada = registrarEntrada({ ...item, tipo: "compra", origemTipo: "compra_estoque", origemId: compra.id }, tx);
    const [registro] = tx.insert(compraEstoqueItem).values({ compraId: compra.id, produtoId: item.produtoId, apresentacaoId: item.apresentacaoId, quantidade: item.quantidade, quantidadeBase: entrada.quantidadeBase }).returning().all();
    return registro;
  });
  return { ...compra, itens };
}
