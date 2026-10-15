# Dashboard V1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform `/dashboard` into a period-aware operational dashboard with consistent financial metrics, alerts, charts, and operational shortcuts.

**Architecture:** Extend the existing authenticated `/api/dashboard` into the sole aggregate source for dashboard data. A server-side service computes selected-period financial data separately from current operational state; focused client components render the response with React Query and existing shadcn primitives.

**Tech Stack:** Next.js 15, TypeScript, Drizzle ORM/SQLite, TanStack React Query, Tailwind CSS, shadcn/ui, Lucide, native SVG/CSS.

**Spec:** `docs/superpowers/specs/2026-10-08-dashboard-v1-design.md`

## Global Constraints

- Keep `consumo` concluído as the Dashboard V1 source of faturamento; do not count later comanda receipts again.
- Keep `recebimento` confirmado and `recebimento_parcela` as the source of received totals and payment distribution.
- Use `America/Sao_Paulo` for all Dashboard period boundaries and labels.
- Exclude legacy `venda` rows from Dashboard V1 metrics; preserve them in historical screens.
- Do not modify migrations, database schema, financial/stock business rules, authentication, sidebar, PDV, or Venda Rápida.
- Use CSS/SVG charts; do not add dependencies.
- Do not automatically commit.
- Write tests with each behavior; do not execute tests, build, or lint without a separate authorization.

## Review Focus

- A partially paid comanda must increase received totals only when a `recebimento` occurs, not when the original `consumo` is created.
- A consumption or receipt that is estornado must disappear from aggregates and payment distribution.
- A selected period near São Paulo midnight must include only the intended operational local interval.
- A prior period total of zero must result in an unavailable comparison, not a misleading percentage.
- A dashboard mutation must invalidate every period-keyed dashboard query after sales, receipts, expenses, stock changes, or product changes.

---

### Task 1: Period contracts and server-side aggregate

**Files:**
- Create: `src/lib/domain/dashboard-period.ts`
- Create: `src/lib/domain/dashboard-period.test.ts`
- Modify: `src/lib/services/dashboard-service.ts`
- Create: `src/lib/services/dashboard-service.test.ts`

**Interfaces:**
- Consumes: `dataOperacional(date)` and Drizzle tables `consumo`, `consumoItem`, `recebimento`, `recebimentoParcela`, `comanda`, `produto`, and `movimentoEstoque`.
- Produces: `parseDashboardPeriod(input, now)` and `obterDashboardV1(input, conexao, now)`.

- [ ] Write failing node tests for Today, Yesterday, 7-day, 30-day, custom windows, equivalent previous windows, and invalid custom dates.
- [ ] Implement `parseDashboardPeriod(input: DashboardPeriodInput, now: Date): DashboardPeriod` using São Paulo boundaries and `previous` windows with equal elapsed duration.
- [ ] Write failing service tests for concluded consumption revenue, excluded estornos, later comanda receipt, payment modalities, zero previous baseline, stock status, open command totals, old commands, and latest global sales.
- [ ] Implement `obterDashboardV1(input: DashboardPeriodInput, conexao?: DB, now?: Date): DashboardV1` with one server aggregate response; keep `obterDashboard()` available until Task 2 switches callers.
- [ ] Review query scopes to ensure the client never receives raw transaction lists for financial aggregation.
- [ ] Defer test execution pending explicit authorization.

### Task 2: Dashboard API and cache contract

**Files:**
- Modify: `src/app/api/dashboard/route.ts`
- Create: `src/app/api/dashboard/route.test.ts`
- Create: `src/hooks/use-dashboard.ts`
- Create: `src/hooks/use-dashboard.test.ts`
- Modify: `src/hooks/use-vendas.ts`
- Modify: `src/hooks/use-comandas.ts`
- Modify: `src/hooks/use-financeiro.ts`
- Modify: `src/hooks/use-estoque.ts`
- Modify: `src/hooks/use-produtos.ts`

**Interfaces:**
- Consumes: `obterDashboardV1()` from Task 1.
- Produces: `useDashboard(period: DashboardPeriodInput)` with query key `['dashboard', period]`.

- [ ] Write failing route tests for unauthenticated access, invalid period parameters, required custom dates, and valid normalized responses.
- [ ] Implement GET parameter validation and call `obterDashboardV1()` from the existing authenticated route.
- [ ] Write failing hook/cache tests proving mutations invalidate `['dashboard']` without changing their existing invalidation keys.
- [ ] Implement `useDashboard` and add dashboard invalidation to sale, comanda, expense, stock, and product mutations.
- [ ] Confirm no mutation behavior changes apart from cache freshness.
- [ ] Defer test execution pending explicit authorization.

### Task 3: Dashboard presentation and period controls

**Files:**
- Modify: `src/app/(dashboard)/dashboard/page.tsx`
- Create: `src/components/dashboard/dashboard-period-filter.tsx`
- Create: `src/components/dashboard/dashboard-metric-card.tsx`
- Create: `src/components/dashboard/dashboard-revenue-chart.tsx`
- Create: `src/components/dashboard/dashboard-payment-distribution.tsx`
- Create: `src/components/dashboard/dashboard-top-products.tsx`
- Create: `src/components/dashboard/dashboard-operational-alerts.tsx`
- Create: `src/components/dashboard/dashboard-recent-sales.tsx`

**Interfaces:**
- Consumes: `DashboardV1` from Task 1 and `useDashboard()` from Task 2.
- Produces: responsive Dashboard sections with no new route or graph dependency.

- [ ] Write component tests for period selection, custom date validation, unavailable comparison copy, and zero-data states.
- [ ] Replace the inline current Dashboard rendering with the new header, filter, four metric cards, chart, payment distribution, top products, alerts, and recent sales sections.
- [ ] Render the sales series as accessible inline SVG with text alternatives; use hourly buckets for Today/Yesterday and daily/adaptive buckets otherwise.
- [ ] Use existing `Button`, `Input`, `Select`, `Badge`, Tailwind tokens, and Lucide icons; retain natural vertical scrolling and responsive grid collapse.
- [ ] Keep current operational values independent of the selected financial period.
- [ ] Defer test execution pending explicit authorization.

### Task 4: Operational shortcuts and regression coverage

**Files:**
- Modify: `src/app/(dashboard)/pdv/page.tsx`
- Modify: `src/lib/pdv-navigation.ts` only if navigation helpers require a documented query target
- Create: `src/app/(dashboard)/dashboard/page.test.tsx` or project-compatible dashboard UI test file

**Interfaces:**
- Consumes: `NovaComandaModal` already mounted by `PDVPage`.
- Produces: `/pdv?novaComanda=1` one-shot modal behavior and Dashboard shortcut links.

- [ ] Write a failing navigation test showing `novaComanda=1` opens the existing modal once and does not duplicate the form.
- [ ] Implement query-parameter consumption in `PDVPage`, preserving all existing comanda state and removing the parameter after opening.
- [ ] Wire Dashboard actions to `/pdv/rapido` and `/pdv?novaComanda=1`.
- [ ] Add regression tests for mobile layout states, empty data, alerts, and action links.
- [ ] Defer visual capture, typecheck, unit tests, and production build until explicit authorization.

## Plan Self-Review

- Spec coverage: tasks cover the aggregate, period comparison, financial separation, chart, payments, top products, operational alerts, recent sales, shortcuts, cache, and responsive presentation.
- Type consistency: Tasks 1 and 2 define the only server/client Dashboard contract; Task 3 consumes it without duplicating aggregate types.
- Review focus: each listed financial, timezone, zero-baseline, and invalidation risk is assigned to Tasks 1 or 2 tests.
- Scope: no migration, dependency, sidebar, PDV workflow, Quick Sale, or authentication change is introduced except the query-driven reuse of the existing New Comanda modal.
