# Cancelamento de Operações Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cancelar vendas, aberturas e fechamentos de caixa com confirmação e registros auditáveis.

**Architecture:** O domínio fará estornos transacionais e registrará o estado/data de cancelamento da sessão de caixa. As rotas expõem comandos específicos, enquanto hooks invalidam todas as consultas afetadas. O histórico mostra o estado e oferece a ação somente quando a operação ainda pode ser cancelada.

**Tech Stack:** Next.js App Router, TypeScript, Drizzle ORM, PostgreSQL, TanStack Query e componentes Radix/shadcn.

**Spec:** `docs/superpowers/specs/2026-10-30-cancelamento-operacoes-design.md`

## Global Constraints

- Não apagar registros financeiros, de caixa ou de estoque.
- Não exigir motivo; cada ação terá apenas modal de confirmação.
- Não executar testes, build ou migrações nesta rodada sem autorização explícita.
- Preservar a alteração local existente em `src/lib/services/history-service.ts`.

## Review Focus

- Venda já estornada deve permanecer idempotente e não devolver estoque pela segunda vez.
- Venda com recebimento ou débito de comanda já estornado não pode criar totais negativos.
- Abertura com venda, recebimento ou sangria deve recusar o cancelamento.
- Fechamento não pode ser revertido quando houver sessão posterior.
- As ações visíveis no histórico devem refletir as validações do servidor, mas nunca substituí-las.

---

### Task 1: Modelo auditável de eventos e estado de caixa

**Files:**
- Modify: `src/db/schema.postgres.ts`, `src/db/schema.ts`
- Create: `src/db/migrations-postgres/0005_cancelamento_operacoes.sql`
- Modify: `src/lib/services/cash-register-service.ts`, `src/lib/services/cash-register-service.test.ts`

**Interfaces:**
- Produces: `cancelarAberturaCaixa(caixaId, conexao?, agora?)` and `cancelarFechamentoCaixa(caixaId, conexao?, agora?)`.
- Produces: persisted cancellation state consumed by history.

- [ ] Add cancelled-session support and cancellation timestamps/migration; replace the single-session-per-day constraint with one active session per operational day.
- [ ] Implement cancellation of an opening only when the session is open and has no consumos, recebimentos or sangrias; mark it cancelled and log the event.
- [ ] Implement reversal of a closing only when the target session is closed and no later session exists; restore the open state and log the event.
- [ ] Add focused service tests for allowed cancellation and each rejected dependency case; do not run them in this round.

### Task 2: Estorno de venda integrada

**Files:**
- Modify: `src/lib/services/sales-service.ts`, `src/lib/services/sales-service.test.ts`
- Modify: `src/app/api/vendas/route.ts`

**Interfaces:**
- Produces: `cancelarConsumo(consumoId, conexao?, agora?)`.
- Consumes: the open-session guard and inventory movements associated with `consumo`.

- [ ] Implement a transaction that verifies the consumption is concluded in its currently open cash session, reverses each stock movement once, marks immediate receipts as estornado, reverses active command debits, and marks the consumption estornado.
- [ ] Add `DELETE /api/vendas/:id` (or a dedicated cancellation route) with authentication and domain-error mapping.
- [ ] Add focused tests for immediate payment, command allocation, repeat cancellation and closed-cash rejection; do not run them in this round.

### Task 3: APIs, query invalidation and history projection

**Files:**
- Create: `src/app/api/caixa/[id]/cancelar-abertura/route.ts`
- Create: `src/app/api/caixa/[id]/cancelar-fechamento/route.ts`
- Modify: `src/hooks/use-caixa.ts`, `src/hooks/use-vendas.ts`
- Modify: `src/lib/services/history-service.ts`, `src/lib/services/history-service.test.ts`

**Interfaces:**
- Produces: `useCancelarAberturaCaixa`, `useCancelarFechamentoCaixa`, and `useCancelarVenda`.
- Consumes: cancellation endpoints and returns refreshed `CaixaAtualAPI` / history data.

- [ ] Expose authenticated cancellation routes with integer IDs and meaningful 400/409 responses.
- [ ] Add mutations that invalidate cash, sales, stock, commands, finance and dashboard query keys after success.
- [ ] Extend the history projection to show cancelled openings, reversed closings and estorned sales without treating them as confirmed totals.
- [ ] Add projection tests for event labels/status and sale-estorno visibility; do not run them in this round.

### Task 4: Confirmation UI in cash history

**Files:**
- Modify: `src/components/caixa/cash-history-panel.tsx`
- Modify: `src/hooks/use-vendas.ts`

**Interfaces:**
- Consumes: history cancelability metadata and cancellation hooks.
- Produces: a confirmation modal and one action per cancelable operation.

- [ ] Add a compact cancel action beside only eligible sales, openings and closings.
- [ ] Reuse the existing `AlertDialog` pattern: describe the exact operation, offer Voltar/Confirmar cancelamento, disable dismissal/action while pending, and show the API error via toast.
- [ ] Refresh history and related totals after a successful cancellation; keep the print receipt available.
- [ ] Add component-level assertions for action visibility and confirmation request wiring; do not run them in this round.

## Self-review

- Spec coverage: Tasks 1–4 cover every listed operation, audit constraint, modal confirmation and no-reason requirement.
- Type consistency: services own mutations, routes map domain errors, hooks own invalidation, and history/UI consume the public fields.
- Review focus: each listed failure mode is assigned to Tasks 1, 2, 3 or 4.
- Proportion: the plan defines interfaces and constraints without prescribing implementation bodies.
