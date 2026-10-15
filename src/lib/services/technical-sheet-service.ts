import { eq, inArray } from "drizzle-orm";
import { fichaTecnicaItem, produto } from "../../db/schema.postgres";
import type { EstoqueTx } from "./inventory-service";
import { validarFichaTecnica, type ItemFichaCadastro } from "./catalog-validation";

export class ErroProdutoFichaNaoEncontrado extends Error {}

export async function salvarFichaTecnica(produtoPreparadoId: number, itens: ItemFichaCadastro[], tx: EstoqueTx) {
  const ids = [...new Set([produtoPreparadoId, ...itens.map((item) => item.ingredienteId)])];
  const produtos = await tx.select({ id: produto.id, tipoEstoque: produto.tipoEstoque }).from(produto).where(inArray(produto.id, ids));
  if (!produtos.some((p) => p.id === produtoPreparadoId)) throw new ErroProdutoFichaNaoEncontrado("Produto não encontrado.");
  validarFichaTecnica(produtoPreparadoId, itens, new Map(produtos.map((p) => [p.id, p.tipoEstoque])));
  await tx.delete(fichaTecnicaItem).where(eq(fichaTecnicaItem.produtoPreparadoId, produtoPreparadoId));
  if (!itens.length) return [];
  return tx.insert(fichaTecnicaItem).values(itens.map((item) => ({ produtoPreparadoId, ...item }))).returning();
}
