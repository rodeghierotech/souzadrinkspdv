import { z } from "zod";
import type { TipoEstoque } from "../../db/schema.postgres";

export type StatusEstoque = "normal" | "baixo" | "sem_estoque";
export const estoqueMinimoSchema = z.number().int().safe().nonnegative("Estoque mínimo deve ser zero ou positivo");

export function obterStatusEstoque(
  produto: { tipoEstoque: TipoEstoque; estoqueMinimo: number; conteudoEmbalagemMl: number | null },
  saldo: { unidadesFechadas: number; volumeAbertoMl: number },
): StatusEstoque | null {
  if (produto.tipoEstoque !== "unidade" && produto.tipoEstoque !== "liquido") return null;
  const disponivel = produto.tipoEstoque === "liquido"
    ? saldo.unidadesFechadas * (produto.conteudoEmbalagemMl ?? 0) + saldo.volumeAbertoMl
    : saldo.unidadesFechadas;
  if (disponivel <= 0) return "sem_estoque";
  return disponivel <= produto.estoqueMinimo ? "baixo" : "normal";
}
