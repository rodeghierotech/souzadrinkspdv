import { eq } from "drizzle-orm";
import { fichaTecnicaItem, produto, type TipoEstoque } from "../../db/schema.postgres";
import type { EstoqueTx } from "./inventory-service";

export class ErroIntegridadeFicha extends Error {}

export async function validarMudancaTipoEstoque(produtoId: number, novoTipo: TipoEstoque, tx: EstoqueTx) {
  const [atual] = await tx.select({ tipoEstoque: produto.tipoEstoque }).from(produto).where(eq(produto.id, produtoId)).limit(1);
  if (!atual) throw new ErroIntegridadeFicha("Produto não encontrado.");
  if (atual.tipoEstoque === novoTipo) return;
  if (novoTipo !== "liquido") {
    const ingrediente = (await tx.select({ id: fichaTecnicaItem.id }).from(fichaTecnicaItem).where(eq(fichaTecnicaItem.ingredienteId, produtoId)).limit(1))[0];
    if (ingrediente) throw new ErroIntegridadeFicha("Produto usado como ingrediente líquido em ficha técnica; remova a referência antes de mudar o tipo.");
  }
  if (novoTipo !== "preparado") {
    const ficha = (await tx.select({ id: fichaTecnicaItem.id }).from(fichaTecnicaItem).where(eq(fichaTecnicaItem.produtoPreparadoId, produtoId)).limit(1))[0];
    if (ficha) throw new ErroIntegridadeFicha("Produto preparado possui ficha técnica; remova a ficha explicitamente antes de mudar o tipo.");
  }
}
