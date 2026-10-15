export type ProdutoPesquisavel = {
  nome: string;
  codigoBarras?: string | null;
};

/**
 * Retorna um produto apenas quando a busca atual não deixa dúvida sobre qual
 * item deve entrar no carrinho. A lista recebida já respeita os filtros da UI.
 */
export function produtoUnicoParaBusca<T extends ProdutoPesquisavel>(produtos: readonly T[], busca: string): T | null {
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  if (!termo) return null;

  const exatos = produtos.filter((produto) =>
    produto.nome.toLocaleLowerCase("pt-BR") === termo || produto.codigoBarras === busca.trim()
  );

  if (exatos.length === 1) return exatos[0];
  return produtos.length === 1 ? produtos[0] : null;
}
