# SOUZA DRINKS & Conveniência — Sistema PDV

Sistema de Ponto de Venda completo para a SOUZA DRINKS & Conveniência. Comandas, produtos, leitor de código de barras e autenticação admin.

## Stack

- **Next.js 15** (App Router)
- **Drizzle ORM** + **PostgreSQL** (Supabase)
- **Better Auth** (autenticação local)
- **shadcn/ui** + **TailwindCSS**
- **TanStack React Query**

---

## 🚀 Instalação e Setup

### 1. Instalar dependências

```bash
npm install
# ou
pnpm install
# ou
yarn install
```

### 2. Configurar variáveis de ambiente

Crie o arquivo `.env.local` na raiz do projeto:

```env
BETTER_AUTH_SECRET=sua-chave-secreta-super-segura-minimo-32-caracteres
BETTER_AUTH_URL=http://localhost:3000
NEXT_PUBLIC_BETTER_AUTH_URL=http://localhost:3000
# Supabase Transaction Pooler. Nunca publique a senha deste valor.
DATABASE_URL=postgresql://postgres.PROJECT_REF:SUA_SENHA@aws-0-SUA_REGIAO.pooler.supabase.com:6543/postgres
```

> ⚠️ A chave `BETTER_AUTH_SECRET` deve ter pelo menos 32 caracteres. Use um gerador de string aleatória.

### 3. Rodar as migrations do banco de dados

As migrations PostgreSQL são aplicadas no projeto Supabase configurado em `DATABASE_URL`.

```bash
npm run db:push
```

Isso cria ou atualiza as tabelas necessárias no PostgreSQL.

**Alternativa — usando migrate:**

```bash
npm run db:migrate
```

Após migrar, faça a contagem física inicial no módulo **Estoque** e registre entradas/ajustes.

### 4. Popular o banco com produtos de exemplo (opcional)

```bash
npm run db:seed
```

Isso insere 15 produtos nas categorias: cerveja, copão, combo e bebida.

### 5. Iniciar o servidor de desenvolvimento

```bash
npm run dev
```

Acesse: [http://localhost:3000](http://localhost:3000)

---

## 🔐 Primeiro Acesso

1. Acesse `/login`
2. Clique em **"Criar conta admin"**
3. Informe nome, email e senha (mínimo 8 caracteres)
4. Faça login

O sistema redireciona automaticamente para o PDV.

### Credenciais da demonstração local

Após executar `npm run demo:seed`, use a conta abaixo para entrar na base de demonstração:

```text
E-mail: demo@souzadrinks.local
Senha: Demo@123456
```

Essas credenciais são exclusivas da base local de demo e não devem ser usadas em produção.

---

## 📦 Scripts disponíveis

| Script | Descrição |
|--------|-----------|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run start` | Iniciar produção |
| `npm run db:push` | Aplicar schema ao banco (desenvolvimento) |
| `npm run db:migrate` | Rodar migrations formais |
| `npm run db:generate` | Gerar nova migration a partir do schema |
| `npm run db:studio` | Abrir Drizzle Studio (GUI do banco) |
| `npm run db:seed` | Popular banco com dados de exemplo |

---

## 🖥️ Funcionalidades

### PDV (Balcão)
- Criar comandas com nome, número ou geração automática
- Grid de produtos com filtro por categoria
- Busca rápida por nome
- Adicionar produto com 1 clique
- Suporte a leitor de código de barras (USB/Bluetooth)
- Feedback visual ao adicionar produto
- Painel lateral com itens da comanda e total em tempo real
- Fechar ou cancelar comanda

### Leitor de Código de Barras
- Plug-and-play — leitores USB funcionam como teclado
- Ao escanear: busca o produto e adiciona na comanda automaticamente
- Se não encontrado: abre modal de cadastro rápido com o código preenchido

### Produtos
- Cadastro com nome, marca, preço, categoria e código de barras
- Unidade física configurável: unidade, líquido em ml, preparado ou sem controle
- Apresentações em ml, litro, unidade, caixa e dose, cada uma com conversão e preço opcional
- Ficha técnica de copões preparados e dose configurável por garrafa
- Edição e remoção (soft delete)
- Filtro por categoria e busca por nome/código
- Tabela com ações contextuais (hover)

### Comandas - Histórico
- Filtro por status: Abertas, Fechadas, Canceladas, Todas
- Resumo de faturamento
- Detalhe da comanda ao clicar

### Operação integrada

- Abra o **Caixa** antes de vender, lançar consumo, receber ou estornar comandas.
- Uma venda pode ser dividida entre clientes: parte paga na hora e parte enviada para uma comanda existente ou criada durante o rateio.
- Pagamentos aceitam parcelas em dinheiro, PIX e cartão. O troco usa o valor entregue, mas somente o valor devido entra no caixa.
- Recebimentos de comanda podem ser parciais; a comanda fecha automaticamente apenas quando o saldo chega a zero.
- Ao vender dose/ml sem volume aberto, o sistema solicita confirmação para abrir uma embalagem. Estoque negativo também exige confirmação explícita.
- Compras e despesas entram no resultado mensal. O resultado considera recebimentos confirmados no período, menos compras e despesas; comandas pendentes não contam como receita até o pagamento.
- O histórico unificado preserva vendas antigas e mostra vendas, débitos e recebimentos novos sem criar movimentos retroativos de estoque.

### Primeiro estoque após a migração

1. Cadastre marca, tipo de estoque e conteúdo da embalagem de cada produto.
2. Cadastre apresentações (por exemplo, garrafa e caixa com 12) e seus preços.
3. Para líquidos, informe ml por embalagem e volume padrão da dose.
4. Para copões, cadastre a ficha técnica com os ingredientes em ml.
5. Conte o estoque físico e registre o saldo inicial no módulo Estoque.

> Não rode seed em um banco real já em uso. `npm run db:seed` é aditivo e não altera saldos, mas serve apenas para completar um catálogo de exemplo.

---

## 🎨 Design

Tema escuro inspirado na identidade da SOUZA DRINKS & Conveniência:
- Fundo: `#080808` / `#111111`
- Dourado: `#C9A84C` / `#E8C96A`
- Tipografia: Playfair Display (display) + Inter (corpo)

---

## 🏗️ Estrutura do Projeto

```
src/
├── app/
│   ├── (auth)/login/          # Página de login
│   ├── (dashboard)/
│   │   ├── layout.tsx         # Layout com sidebar
│   │   ├── pdv/               # Tela do caixa
│   │   ├── comandas/          # Histórico de comandas
│   │   └── produtos/          # Gestão de produtos
│   ├── api/
│   │   ├── auth/[...all]/     # Better Auth handler
│   │   ├── produtos/          # CRUD de produtos
│   │   └── comandas/          # CRUD de comandas + itens
│   ├── globals.css
│   └── layout.tsx
├── components/
│   ├── layout/sidebar.tsx     # Navegação lateral
│   ├── pdv/                   # Componentes do PDV
│   │   ├── comanda-card.tsx
│   │   ├── comanda-detail.tsx
│   │   ├── nova-comanda-modal.tsx
│   │   └── produto-grid.tsx
│   ├── produtos/              # Componentes de produtos
│   │   ├── produto-form.tsx
│   │   └── produto-table.tsx
│   ├── ui/                    # shadcn/ui components
│   └── providers.tsx
├── db/
│   ├── index.ts               # Conexão PostgreSQL
│   ├── schema.postgres.ts     # Schema Drizzle PostgreSQL
│   ├── seed.ts                # Seed de dados
│   └── migrations/
├── hooks/
│   ├── use-comandas.ts        # React Query - comandas
│   ├── use-produtos.ts        # React Query - produtos
│   └── use-barcode.ts         # Hook leitor de código de barras
├── lib/
│   ├── auth.ts                # Better Auth server
│   ├── auth-client.ts         # Better Auth client
│   └── utils.ts               # Utilitários
├── middleware.ts              # Proteção de rotas
└── types/index.ts             # TypeScript types
```

---

## 🔧 Deploy em Produção

### Variáveis de ambiente para produção:

```env
BETTER_AUTH_SECRET=chave-producao-ultra-segura-32-chars
BETTER_AUTH_URL=https://seu-dominio.com
NEXT_PUBLIC_BETTER_AUTH_URL=https://seu-dominio.com
DATABASE_URL=postgresql://postgres.PROJECT_REF:SUA_SENHA@aws-0-SUA_REGIAO.pooler.supabase.com:6543/postgres
```

### Build:

```bash
npm run build
npm run start
```

> Em produção, use o pooler do Supabase ou outra conexão PostgreSQL gerenciada. Nunca publique a senha no repositório.

## Estado de verificação desta implementação

As migrations e o seed PostgreSQL devem ser executados no projeto Supabase configurado antes de usar dados reais. O build depende de uma `DATABASE_URL` PostgreSQL válida no ambiente.

---

## 💡 Sugestões de Melhorias Futuras

1. **Relatório de vendas** — Faturamento por dia/semana/mês com gráficos
2. **Múltiplos usuários** — Roles (admin, operador) com permissões diferentes
3. **Impressão de comanda** — Integração com impressoras térmicas via ESC/POS
4. **Controle de estoque** — Quantidade em estoque por produto com alertas
5. **Formas de pagamento** — PIX, dinheiro, cartão com controle de troco
6. **Modo offline** — Service Worker + IndexedDB para funcionar sem internet
7. **Backup automático** — Backups e PITR do PostgreSQL gerenciado
8. **Dashboard analytics** — Produtos mais vendidos, horário de pico, ticket médio
9. **Multi-adega** — Suporte a múltiplas filiais com banco compartilhado (PostgreSQL)
10. **PWA** — Instalação como app no celular/tablet para uso no balcão

---

© 2025 SOUZA DRINKS & Conveniência · PDV v1.0
