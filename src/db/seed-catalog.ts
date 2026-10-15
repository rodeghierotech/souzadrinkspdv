import type { NovoProduto, Produto } from "./schema.postgres";

export function metadadosAusentesDoExemplo(existente: Produto, exemplo: NovoProduto): Partial<NovoProduto> {
  const metadados: Partial<NovoProduto> = {};
  if (!existente.marca && exemplo.marca) metadados.marca = exemplo.marca;
  if (existente.conteudoEmbalagemMl == null && exemplo.conteudoEmbalagemMl != null) metadados.conteudoEmbalagemMl = exemplo.conteudoEmbalagemMl;
  if (existente.volumeDoseMl == null && exemplo.volumeDoseMl != null) metadados.volumeDoseMl = exemplo.volumeDoseMl;
  return metadados;
}
