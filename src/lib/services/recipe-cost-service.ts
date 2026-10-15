import { desc, eq, inArray } from "drizzle-orm";
import type { PostgresDb } from "../../db/postgres";
import { compraEstoque, compraEstoqueItem, fichaTecnicaItem, produto } from "../../db/schema.postgres";
import type { EstoqueTx } from "./inventory-service";

export type CustoReceita = {
  custoEstimadoCentavos: number;
  ingredientesSemCusto: { id: number; nome: string }[];
};

/** Calcula a receita usando a última compra de item único ou o custo de referência do ingrediente. */
export async function calcularCustoReceita(produtoPreparadoId: number, tx: PostgresDb | EstoqueTx): Promise<CustoReceita> {
  const itens = await tx.select().from(fichaTecnicaItem).where(eq(fichaTecnicaItem.produtoPreparadoId, produtoPreparadoId));
  if (!itens.length) return { custoEstimadoCentavos: 0, ingredientesSemCusto: [] };

  const ids = [...new Set(itens.map((item) => item.ingredienteId))];
  const ingredientes = await tx.select({ id: produto.id, nome: produto.nome, tipoEstoque: produto.tipoEstoque, conteudoEmbalagemMl: produto.conteudoEmbalagemMl, custoCentavos: produto.custoCentavos }).from(produto).where(inArray(produto.id, ids));
  const porId = new Map(ingredientes.map((ingrediente) => [ingrediente.id, ingrediente]));
  const itensCompra = await tx.select({ compraId: compraEstoqueItem.compraId, produtoId: compraEstoqueItem.produtoId, quantidadeBase: compraEstoqueItem.quantidadeBase, custoTotalCentavos: compraEstoque.custoTotalCentavos, data: compraEstoque.data, createdAt: compraEstoque.createdAt }).from(compraEstoqueItem).innerJoin(compraEstoque, eq(compraEstoqueItem.compraId, compraEstoque.id)).where(inArray(compraEstoqueItem.produtoId, ids)).orderBy(desc(compraEstoque.data), desc(compraEstoque.createdAt));
  const quantidadeItensPorCompra = new Map<number, number>();
  for (const item of await tx.select({ compraId: compraEstoqueItem.compraId }).from(compraEstoqueItem)) quantidadeItensPorCompra.set(item.compraId, (quantidadeItensPorCompra.get(item.compraId) ?? 0) + 1);

  const ultimaCompra = new Map<number, typeof itensCompra[number]>();
  for (const compra of itensCompra) if (!ultimaCompra.has(compra.produtoId) && quantidadeItensPorCompra.get(compra.compraId) === 1) ultimaCompra.set(compra.produtoId, compra);

  let custo = 0;
  const ingredientesSemCusto: { id: number; nome: string }[] = [];
  for (const item of itens) {
    const ingrediente = porId.get(item.ingredienteId);
    const compra = ultimaCompra.get(item.ingredienteId);
    const quantidadeUsada = item.quantidadeMl ?? item.quantidadeUnidades;
    const baseDaCompra = ingrediente?.tipoEstoque === "liquido" ? compra && ingrediente.conteudoEmbalagemMl ? compra.quantidadeBase * ingrediente.conteudoEmbalagemMl : 0 : compra?.quantidadeBase ?? 0;
    const custoPorBase = compra && baseDaCompra > 0
      ? compra.custoTotalCentavos / baseDaCompra
      : ingrediente?.custoCentavos !== null && ingrediente?.custoCentavos !== undefined
        ? ingrediente.tipoEstoque === "liquido" && ingrediente.conteudoEmbalagemMl
          ? ingrediente.custoCentavos / ingrediente.conteudoEmbalagemMl
          : ingrediente.custoCentavos
        : null;
    if (!ingrediente || !quantidadeUsada || custoPorBase === null) {
      ingredientesSemCusto.push({ id: item.ingredienteId, nome: ingrediente?.nome ?? `Produto #${item.ingredienteId}` });
      continue;
    }
    custo += custoPorBase * quantidadeUsada;
  }
  return { custoEstimadoCentavos: Math.round(custo), ingredientesSemCusto };
}
