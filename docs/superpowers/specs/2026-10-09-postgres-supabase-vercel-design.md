# Migração PostgreSQL, Supabase e Vercel — Especificação

## Objetivo

Publicar o SOUZA DRINKS & Conveniência em uma arquitetura gratuita com dados
duráveis: Vercel para a aplicação Next.js e Supabase PostgreSQL para autenticação
e dados operacionais. A produção começa vazia; PostgreSQL passa a ser usado em
produção, desenvolvimento, testes e homologação.

## Decisões confirmadas

- Não há dados operacionais reais a importar.
- A produção começará sem usuários, produtos, estoque, comandas, vendas ou caixa.
- O primeiro administrador será criado pelo fluxo atual de cadastro.
- O PostgreSQL será o único banco executável da aplicação. Os arquivos SQLite
  locais ficam somente como cópias históricas, sem suporte de runtime.
- O navegador não terá acesso direto ao PostgreSQL ou a chaves administrativas do
  Supabase.
- A implementação não altera regras financeiras, estoque, telas ou fluxos do PDV.

## Arquitetura de produção

```text
Navegador
  -> Vercel / Next.js (rotas e Server Components)
       -> pooler transacional do Supabase
            -> PostgreSQL
```

O Next.js continuará sendo o único cliente do banco. A conexão usará `postgres`
e `drizzle-orm/postgres-js`, com a URI do Transaction Pooler do Supabase, SSL e
`prepare: false`. Isso evita expor chaves de banco ao cliente e é compatível com
execuções transitórias da Vercel.

## Banco e schema

1. Criar schema PostgreSQL com `pgTable` e tipos equivalentes aos atuais:
   inteiros, `numeric`/`double precision` onde já há valores decimais legados,
   `timestamp with time zone`, booleanos, índices e constraints.
2. Preservar nomes físicos de tabelas e colunas existentes para manter contratos
   internos e evitar alterar APIs.
3. Gerar uma migration PostgreSQL inicial, independente das migrations SQLite.
   Ela cria o banco vazio completo, inclusive as tabelas do Better Auth.
4. Arquivar as migrations e schemas SQLite fora do runtime. Produção,
   desenvolvimento e testes não podem executar migrations SQLite.
5. Criar uma configuração Drizzle PostgreSQL, acionada com
   `DATABASE_URL` e sem carregar o `.env.local` de demonstração em produção.

## Acesso ao banco e transações

O driver SQLite atual executa transações síncronas. PostgreSQL usa Promises;
assim, cada serviço que grava dados deve passar a expor operações `async` e usar
`await db.transaction(async (tx) => ...)`.

As conversões devem preservar os limites atuais de transação. Em especial:

- vendas, rateios, recebimentos, caixa e baixa de estoque continuam em uma única
  transação por operação;
- idempotência continua sendo validada dentro da transação;
- confirmações de estoque e estornos mantêm os mesmos erros e respostas HTTP;
- leituras não recebem transações novas sem necessidade.

## Autenticação e segurança

O Better Auth continuará local ao Next.js e usará o adaptador Drizzle com
`provider: "pg"`. `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`,
`NEXT_PUBLIC_BETTER_AUTH_URL` e `DATABASE_URL` serão configurados apenas no
painel da Vercel. A URL pública será adicionada a `trustedOrigins` por meio da
variável de ambiente; não haverá domínio fixo de produção no código.

Não serão usadas `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` ou acesso
direto do navegador nesta fase.

## Testes e homologação

- Converter os testes de serviço para o banco PostgreSQL de teste, mantendo seus
  cenários e expectativas financeiras.
- Executar migrations em uma instância PostgreSQL isolada de teste antes dos
  testes que dependem de banco.
- Manter testes puros de domínio sem conexão externa.
- Validar os fluxos críticos: cadastro/login, abertura/fechamento de caixa,
  venda rápida, divisão, comanda, recebimento parcial, estoque, ficha técnica,
  despesas, comprovantes e dashboard.
- Executar typecheck, lint disponível, `git diff --check` e build antes de
  configurar publicação.

## Deploy e cutover

1. Criar o projeto Supabase e guardar a URI do pooler somente como segredo.
2. Aplicar a migration PostgreSQL no banco vazio.
3. Criar o projeto Vercel conectado ao repositório e configurar as variáveis de
   produção.
4. Fazer um deploy de pré-produção, criar um administrador de teste e realizar
   a homologação funcional.
5. Só após aprovação explícita, promover o deploy para produção e criar o
   administrador operacional.

Os arquivos SQLite e credenciais de demonstração locais não são publicados.

## Fora de escopo

- Importação de dados SQLite existentes ou manutenção de modo SQLite.
- Alteração de UX ou regras de negócio.
- Integração com APIs públicas do Supabase, Realtime, Storage ou Auth do
  Supabase.
- Escala horizontal, múltiplas filiais e permissões por cargo.
- Publicação automática sem aprovação do usuário.

## Riscos e mitigação

| Risco | Mitigação |
| --- | --- |
| Conversão parcial de transações quebra atomicidade | Migrar por serviço, com testes de sucesso, erro e idempotência. |
| Divergência entre SQLite local e PostgreSQL | Isolar schemas/configurações e testar produção com PostgreSQL. |
| Esgotamento de conexões serverless | Usar Transaction Pooler, `prepare: false` e limitar conexões no cliente. |
| Segredo exposto no bundle | Usar somente variáveis sem prefixo `NEXT_PUBLIC_` no servidor. |
| Deploy antes da homologação | Separar pré-produção e produção, exigindo aprovação antes do cutover. |
