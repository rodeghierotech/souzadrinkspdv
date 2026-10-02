import type { DB } from "../../db";
import { compraEstoque, compraEstoqueItem } from "../../db/schema";
import { registrarEntrada, type EstoqueTx } from "./inventory-service";

export type CompraInput = {
  data: string;
  custoTotalCentavos: number;
  observacao?: string;
  itens: { produtoId: number; apresentacaoId: number; quantidade: number }[];
};

export function registrarCompra(input: CompraInput, tx: DB | EstoqueTx) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.data) || Number.isNaN(Date.parse(`${input.data}T12:00:00`))) throw new Error("Data de compra inválida.");
  if (!Number.isSafeInteger(input.custoTotalCentavos) || input.custoTotalCentavos <= 0) throw new Error("Custo total da compra deve ser positivo em centavos.");
  if (!input.itens.length) throw new Error("Compra exige ao menos um item.");
  const database = tx as DB;
  const [compra] = database.insert(compraEstoque).values({ data: input.data, custoTotalCentavos: input.custoTotalCentavos, observacao: input.observacao?.trim() || null }).returning().all();
  const itens = input.itens.map((item) => {
    const entrada = registrarEntrada({ ...item, tipo: "compra", origemTipo: "compra_estoque", origemId: compra.id }, tx);
    const [registro] = database.insert(compraEstoqueItem).values({ compraId: compra.id, produtoId: item.produtoId, apresentacaoId: item.apresentacaoId, quantidade: item.quantidade, quantidadeBase: entrada.quantidadeBase }).returning().all();
    return registro;
  });
  return { ...compra, itens };
}
