type VariaveisBanco = Readonly<Record<string, string | undefined>>;

function normalizarUrl(valor: string | undefined) {
  return valor?.trim();
}

function exigirUrlPostgres(valor: string | undefined) {
  const url = normalizarUrl(valor);
  if (!url) throw new Error("DEMO_DATABASE_URL é obrigatória para executar o seed demonstrativo.");
  if (!/^postgres(?:ql)?:\/\//i.test(url)) {
    throw new Error("DEMO_DATABASE_URL deve usar uma URL PostgreSQL.");
  }
  return url;
}

/**
 * O seed demonstrativo pode limpar registros, portanto nunca herda a URL do
 * runtime. A igualdade literal também bloqueia o erro comum de copiar a mesma
 * string para os ambientes de demonstração, operação e testes.
 */
export function obterUrlBancoDemo(variaveis: VariaveisBanco) {
  const urlDemo = exigirUrlPostgres(variaveis.DEMO_DATABASE_URL);
  if (urlDemo === normalizarUrl(variaveis.DATABASE_URL)) {
    throw new Error("O banco demonstrativo não pode apontar para a URL operacional.");
  }
  if (urlDemo === normalizarUrl(variaveis.TEST_DATABASE_URL)) {
    throw new Error("O banco demonstrativo não pode apontar para a URL de testes.");
  }
  return urlDemo;
}
