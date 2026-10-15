# Redesign da Venda Rápida Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remodelar `/pdv/rapido` como um checkout operacional de duas colunas sem alterar regras de venda.

**Architecture:** `QuickSale` mantém estados, hooks e callbacks de negócio. Quatro componentes visuais extraídos recebem props derivadas, retornam eventos pelo pai e reutilizam os primitives shadcn/Radix já presentes. A responsividade preserva o painel alternável atual abaixo do espaço necessário para checkout seguro.

**Tech Stack:** Next.js 15, React 18, TypeScript, Tailwind CSS, shadcn/Radix, TanStack Query, Lucide.

**Spec:** `docs/superpowers/specs/2026-10-08-venda-rapida-redesign-design.md`

## Global Constraints

- Alterações restritas a `/pdv/rapido` e componentes específicos de Venda Rápida.
- Não alterar sidebar, APIs, banco, migrations, autenticação, contratos, regras de estoque, cálculo de preço, promoções, pagamentos, rateios ou persistência.
- Não exibir dados de estoque inexistentes no retorno do catálogo.
- Não adicionar dependências ou alterar a configuração de testes.
- Reutilizar primitives shadcn/Radix existentes.
- Validar ao final com os comandos e fluxos disponíveis; registrar limitações reais.

## Review Focus

- Scanner enquanto o operador digita pagamento: a busca não pode recuperar foco nem interpretar digitação normal como código.
- Produto com múltiplas apresentações: uma ação deve incluir uma única apresentação, sem propagação que duplique itens.
- Cartão sem modalidade: a finalização continua bloqueada até débito ou crédito estar selecionado.
- Caixa fechado e confirmação de estoque: a remodelação não pode liberar venda nem ocultar os diálogos existentes.
- Altura de 768px: rolagem deve ficar dentro de catálogo/carrinho e o botão final não pode desaparecer.

### Task 1: Extrair cabeçalho e catálogo operacional

**Files:**
- Create: `src/components/pdv/quick-sale-header.tsx`
- Create: `src/components/pdv/quick-sale-catalog.tsx`
- Create: `src/components/pdv/quick-sale-product-card.tsx`
- Modify: `src/components/pdv/quick-sale.tsx`
- Modify: `src/app/(dashboard)/pdv/rapido/page.tsx`

**Interfaces:**
- Consumes: `ProdutoAPI`, promoção calculada, quantidade por produto e callbacks de `QuickSale`.
- Produces: componentes de apresentação sem fetch/mutation próprios.

- [ ] Escrever testes puros para a contagem agregada e para a condição de correspondência única no fluxo de busca, usando os helpers já existentes ou um helper visual mínimo.
- [ ] Executar os testes novos e observar falha antes da extração.
- [ ] Implementar `QuickSaleHeader`, `QuickSaleCatalog` e `QuickSaleProductCard` com busca, limpeza, filtros, grid automático, atalhos `Escape`/`Enter`, ações acessíveis e estados de carregamento, erro e vazio.
- [ ] Simplificar a página para delegar o cabeçalho de sessão ao `QuickSale`, sem duplicar estado de caixa.
- [ ] Executar os testes novos e confirmar que passam.

### Task 2: Extrair carrinho e checkout de alta densidade

**Files:**
- Create: `src/components/pdv/quick-sale-cart.tsx`
- Modify: `src/components/pdv/quick-sale.tsx`

**Interfaces:**
- Consumes: itens do carrinho, totais, desconto, estado de pagamento, `tipoCartao`, mutações pendentes e callbacks atuais.
- Produces: `QuickSaleCart` que renderiza ações existentes sem construir payloads.

- [ ] Escrever teste de comportamento para qualquer helper visual novo que decidir o estado de finalização ou resumo; não duplicar testes das regras de domínio já cobertas em `pdv-checkout`.
- [ ] Executar o teste e observar falha antes de criar o helper.
- [ ] Implementar o painel com item em três linhas, controles atuais, resumo financeiro, desconto, pagamentos, troco, divisão e CTA final fixos.
- [ ] Acrescentar `AlertDialog` para a limpeza do carrinho, preservando a limpeza programática após venda bem-sucedida.
- [ ] Executar o teste novo e os testes de checkout relacionados.

### Task 3: Integrar layout responsivo e preservar modais

**Files:**
- Modify: `src/components/pdv/quick-sale.tsx`
- Modify: `src/app/(dashboard)/pdv/rapido/page.tsx`

**Interfaces:**
- Consumes: os componentes das Tasks 1 e 2 e os mesmos callbacks de negócio já usados por `QuickSale`.
- Produces: layout de duas colunas desktop e painel alternável em tela estreita.

- [ ] Escrever teste de regressão para o helper de quantidade agregada caso ele não exista após a Task 1.
- [ ] Executar o teste e observar a falha esperada.
- [ ] Aplicar grid com checkout entre 340px e 400px, rolagens independentes e fallback para painéis em largura reduzida; manter `ReceiptModal`, `DiscountModal`, `SplitSaleModal` e `StockConfirmationModal` no contêiner.
- [ ] Executar o teste e confirmar passagem.

### Task 4: Verificação final

**Files:**
- Modify somente se uma correção de regressão for encontrada dentro do escopo.

- [ ] Executar os testes compatíveis do checkout, pagamento parcelado e helpers alterados.
- [ ] Executar lint e build disponíveis.
- [ ] Inspecionar no navegador desktop em 1366×768 e 1920×1080, além de painel estreito; conferir busca, apresentações, quantidade, desconto, dinheiro/troco, cartão, Pix, divisão, estoque e comprovante.
- [ ] Registrar resultados e limitações, inclusive qualquer falha preexistente ou runner indisponível.
