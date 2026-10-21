type VariaveisBanco = Readonly<Record<string, string | undefined>>;

function exigirUrlPostgres(valor: string | undefined, nome: "DATABASE_URL" | "TEST_DATABASE_URL") {
  const url = valor?.trim();
  if (!url) throw new Error(`${nome} é obrigatória para conexão PostgreSQL.`);
  if (!/^postgres(?:ql)?:\/\//i.test(url)) throw new Error(`${nome} deve usar uma URL PostgreSQL.`);
  return url;
}

export function obterUrlBancoProducao(variaveis: VariaveisBanco) {
  return exigirUrlPostgres(variaveis.DATABASE_URL, "DATABASE_URL");
}

export function obterUrlBancoTeste(variaveis: VariaveisBanco) {
  const urlTeste = exigirUrlPostgres(variaveis.TEST_DATABASE_URL, "TEST_DATABASE_URL");
  const urlProducao = variaveis.DATABASE_URL?.trim();
  if (urlProducao && urlTeste === urlProducao) {
    throw new Error("O banco de teste não pode apontar para a URL de produção.");
  }
  return urlTeste;
}

export function opcoesClientePostgres(_url: string) {
  // Em funções serverless, cada instância mantém seu próprio pool. Um único
  // cliente por instância evita exceder o limite do pooler do Supabase.
  return { ssl: "require" as const, prepare: false, max: 1 };
}
