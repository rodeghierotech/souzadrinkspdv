# PostgreSQL, Supabase e Vercel Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the entire SOUZA DRINKS & Conveniência application from SQLite to PostgreSQL and make it deployable on Vercel using a new, empty Supabase database.

**Architecture:** Replace the runtime SQLite driver and schema with a PostgreSQL-only Drizzle setup using `postgres` and Supabase's transaction pooler. Convert database access and transaction-dependent services to async while preserving current external API contracts and financial rules. A separate empty Supabase project is used for automated database tests; Vercel deployment remains a user-approved final step.

**Tech Stack:** Next.js 15, TypeScript, Drizzle ORM PostgreSQL, postgres.js, Better Auth, Supabase PostgreSQL, Vercel, node:test.

**Spec:** `docs/superpowers/specs/2026-10-09-postgres-supabase-vercel-design.md`

## Global Constraints

- PostgreSQL is the only supported runtime database; do not preserve a SQLite runtime path.
- Production starts empty; do not import either existing SQLite database.
- Preserve all financial, inventory, receipt, command, authentication and API behaviors.
- Do not expose `DATABASE_URL` or Supabase administrative credentials to browser code.
- Use a dedicated `TEST_DATABASE_URL`; tests must never connect to production.
- No UI redesign, no dependency unrelated to PostgreSQL, no automatic commit or production deployment.
- Supabase and Vercel account setup/secrets require explicit user participation; never print their values.

## Review Focus

- Duplicate idempotency key under concurrent sale or purchase requests must return the existing result or conflict without duplicate financial records.
- A failure after inventory planning and before receipt creation must roll back every write in the same transaction.
- Connection values missing, malformed, or accidentally pointing tests at production must fail closed before any query.
- Existing card debit/credit, money-change and partial-command payment behavior must persist accurately through PostgreSQL.
- Timestamp/date boundaries must retain the operational-day behavior used by cash, dashboard and history calculations.

---

### Task 1: Establish the PostgreSQL runtime and safe environment contracts

**Files:**
- Modify: `package.json`
- Modify: `.gitignore`
- Create: `.env.postgres.example`
- Create: `src/db/postgres.ts`
- Test: `src/db/index.test.ts`

**Interfaces:**
- Produces PostgreSQL connection helpers and a lazily initialized `postgres`/Drizzle client from `src/db/postgres.ts`.
- Consumes `DATABASE_URL` only on server runtime and `TEST_DATABASE_URL` only in tests.

- [ ] **Step 1: Write failing environment guard tests**

Add tests that import a pure connection-options helper and assert it rejects an absent URL, rejects a test URL equal to `DATABASE_URL`, and sets `prepare: false` for the transaction pooler URL.

- [ ] **Step 2: Run the new environment guard test to verify it fails**

Run: `npx tsx --test src/db/index.test.ts`

Expected: FAIL because the PostgreSQL connection helper does not exist.

- [ ] **Step 3: Add `postgres` and implement server-only database initialization**

Create a lazy, singleton `postgres` client configured from `DATABASE_URL`, SSL and `prepare: false`; pass it to `drizzle-orm/postgres-js`. The current `src/db/index.ts` remains SQLite only until Task 2 replaces the schema, because one Drizzle client cannot type-check a SQLite schema with a PostgreSQL driver. Keep no SQLite imports or filesystem database paths in the new PostgreSQL module.

- [ ] **Step 4: Add a PostgreSQL environment example**

Document only placeholder environment variable names and the distinction between `DATABASE_URL` and `TEST_DATABASE_URL`. Defer Drizzle migration scripts and broad README changes to Task 2/Task 6, because the current schema is still SQLite and those commands must not imply PostgreSQL readiness.

- [ ] **Step 5: Run the environment guard test to verify it passes**

Run: `npx tsx --test src/db/index.test.ts`

Expected: PASS.

### Task 2: Port the schema and create the PostgreSQL baseline migration

**Files:**
- Modify: `src/db/schema.ts`
- Create: `src/db/schema.postgres.ts`
- Create: `drizzle.postgres.config.ts`
- Modify: `src/types/index.ts`
- Create: `src/db/migrations-postgres/0000_postgres_baseline.sql`
- Create: `src/db/migrations-postgres/meta/_journal.json`
- Modify: `src/db/schema-contract.test.ts`
- Create: `src/db/postgres-migration.test.ts`

**Interfaces:**
- Consumes `DB` and PostgreSQL Drizzle types from Task 1.
- Produces the same exported table/type names currently consumed by services and routes, now based on `pgTable`.
- Produces a baseline migration that creates all Better Auth and operational tables in an empty PostgreSQL database.

- [ ] **Step 1: Write failing PostgreSQL schema contract tests**

Test migration into `TEST_DATABASE_URL`, then assert required tables, `custo_centavos`, `estoque_minimo`, `tipo_cartao`, recipe unit columns, foreign keys and unique idempotency keys exist. Add the review-focus test that refuses an unsafe test URL before migration starts.

- [ ] **Step 2: Run the migration contract test to verify it fails**

Run: `npx tsx --test src/db/postgres-migration.test.ts`

Expected: FAIL because PostgreSQL schema/migrations do not exist.

- [ ] **Step 3: Convert Drizzle definitions from SQLite to PostgreSQL**

Create `schema.postgres.ts` from the current SQLite definitions, replacing `sqliteTable`/SQLite column helpers with `pgTable`/PostgreSQL equivalents. Keep the physical table/column names, constraints, unique indexes and exported domain union types. Use `timestamp(..., { withTimezone: true, mode: "date" })` for date fields and PostgreSQL booleans for boolean fields. Keep legacy price columns as a numeric JavaScript number-compatible PostgreSQL type so API contracts do not change. Keep `schema.ts` on the existing SQLite runtime only until Task 3 can convert its synchronous consumers atomically.

- [ ] **Step 4: Generate and review the PostgreSQL baseline migration**

Generate the migration from the new schema into `migrations-postgres`, confirm it contains no SQLite syntax, and retain a clean initial journal. Do not alter or execute legacy SQLite migrations.

- [ ] **Step 5: Run migration contract tests to verify they pass**

Run: `npx tsx --test src/db/postgres-migration.test.ts src/db/schema-contract.test.ts`

Expected: PASS against the isolated test database.

### Task 3: Convert catalog, inventory and recipe services to asynchronous PostgreSQL access

**Files:**
- Modify: `src/lib/services/inventory-service.ts`
- Modify: `src/lib/services/purchase-service.ts`
- Modify: `src/lib/services/technical-sheet-service.ts`
- Modify: `src/lib/services/product-stock-integrity.ts`
- Modify: `src/lib/services/recipe-cost-service.ts`
- Modify: `src/lib/services/catalog-validation.ts`
- Modify: `src/lib/services/inventory-service.test.ts`
- Modify: `src/lib/services/technical-sheet-service.test.ts`
- Modify: `src/lib/services/product-stock-integrity.test.ts`
- Modify: `src/lib/services/recipe-cost-service.test.ts`
- Modify: `src/db/compra-idempotency-migration.test.ts`
- Modify: `src/db/consumo-migration.test.ts`
- Modify: `src/db/stock-minimum-migration.test.ts`

**Interfaces:**
- Consumes `PostgresTransaction` from Task 1 and schema tables from Task 2.
- Produces async variants of inventory reads/writes and technical-sheet operations, preserving exported input/output structures and error messages.
- Later services await these functions inside their parent transaction.

- [ ] **Step 1: Update inventory test fixtures to use the PostgreSQL test database**

Replace in-memory `better-sqlite3` setup with a fixture that truncates the isolated test database before each test and exposes async Drizzle operations. Convert assertions to await fixture inserts and service calls.

- [ ] **Step 2: Run the inventory and technical-sheet tests to verify they fail**

Run: `npx tsx --test src/lib/services/inventory-service.test.ts src/lib/services/technical-sheet-service.test.ts src/lib/services/product-stock-integrity.test.ts src/lib/services/recipe-cost-service.test.ts`

Expected: FAIL because services still use synchronous `.all()`, `.get()` and `.run()` APIs.

- [ ] **Step 3: Convert catalog and inventory service boundaries to async**

Change reads to awaited Drizzle PostgreSQL queries, change writes to awaited `returning()` queries, and type connection parameters as `DB | PostgresTransaction`. Preserve stock confirmation planning and integer validation before issuing writes.

- [ ] **Step 4: Convert purchase, recipe-cost and technical-sheet paths**

Await product lookups, purchase persistence and technical-sheet replacement. Keep purchase idempotency and reference-cost precedence unchanged. Ensure technical-sheet replacement uses delete-and-insert inside the caller transaction.

- [ ] **Step 5: Add rollback coverage for inventory writes**

Add a test that throws after an inventory mutation inside a transaction and asserts no movement remains, covering the transaction review focus.

- [ ] **Step 6: Run catalog/inventory tests to verify they pass**

Run: `npx tsx --test src/lib/services/inventory-service.test.ts src/lib/services/technical-sheet-service.test.ts src/lib/services/product-stock-integrity.test.ts src/lib/services/recipe-cost-service.test.ts`

Expected: PASS.

### Task 4: Convert cash, commands, sales and history to PostgreSQL transactions

**Files:**
- Modify: `src/lib/services/cash-register-service.ts`
- Modify: `src/lib/services/command-service.ts`
- Modify: `src/lib/services/sales-service.ts`
- Modify: `src/lib/services/history-service.ts`
- Modify: `src/lib/services/dashboard-service.ts`
- Modify: `src/lib/pdv-checkout.ts`
- Modify: `src/lib/sales-request.ts`
- Modify: `src/lib/command-item-request.ts`
- Modify: `src/lib/services/cash-register-service.test.ts`
- Modify: `src/lib/services/command-service.test.ts`
- Modify: `src/lib/services/sales-service.test.ts`
- Modify: `src/lib/services/history-service.test.ts`
- Modify: `src/lib/services/dashboard-service.test.ts`
- Modify: `src/lib/pdv-checkout.test.ts`
- Modify: `src/lib/sales-request.test.ts`

**Interfaces:**
- Consumes async inventory/technical-sheet functions from Task 3.
- Produces awaited service and checkout functions with unchanged HTTP-facing result shapes and domain errors.
- Preserves one PostgreSQL transaction per operation that affects money, command balance or stock.

- [ ] **Step 1: Convert cash/command test fixtures and mark existing scenarios async**

Retain all cases for stale open cash, FIFO command credits, partial payment, cancellation and receipt totals, but await fixture queries and service calls.

- [ ] **Step 2: Run cash and command tests to verify they fail**

Run: `npx tsx --test src/lib/services/cash-register-service.test.ts src/lib/services/command-service.test.ts`

Expected: FAIL until synchronous service/database calls are converted.

- [ ] **Step 3: Convert cash and command services to awaited queries/transactions**

Use `await db.transaction(async (tx) => ...)` and preserve conditional update guards for open/closed state. Retain FIFO calculation inputs/results and do not change financial formulas.

- [ ] **Step 4: Convert sale calculation and persistence flow**

Make quotation, promotion lookup, stock planning, idempotency lookup, consumption creation, rateio, receiving and receipt snapshot persistence awaitable within one transaction. Preserve idempotency validation order and all existing `ErroVenda` codes.

- [ ] **Step 5: Add concurrent idempotency regression coverage**

Add a test using two simultaneous valid sale/purchase requests with the same key; assert only one financial record is committed and the second result follows the established replay/conflict behavior.

- [ ] **Step 6: Convert history/dashboard reads and checkout adapters**

Await all database reads, keep returned dashboard/history structures unchanged, and update pure checkout adapters only where their service call became async.

- [ ] **Step 7: Run financial and history tests to verify they pass**

Run: `npx tsx --test src/lib/services/cash-register-service.test.ts src/lib/services/command-service.test.ts src/lib/services/sales-service.test.ts src/lib/services/history-service.test.ts src/lib/services/dashboard-service.test.ts src/lib/pdv-checkout.test.ts src/lib/sales-request.test.ts`

Expected: PASS.

### Task 5: Update API routes and Better Auth for PostgreSQL runtime

**Files:**
- Modify: `src/lib/auth.ts`
- Modify: `src/app/api/auth/[...all]/route.ts`
- Modify: `src/app/api/caixa/abrir/route.ts`
- Modify: `src/app/api/caixa/fechar/route.ts`
- Modify: `src/app/api/comandas/route.ts`
- Modify: `src/app/api/comandas/[id]/route.ts`
- Modify: `src/app/api/comandas/[id]/recebimentos/route.ts`
- Modify: `src/app/api/estoque/ajustes/route.ts`
- Modify: `src/app/api/estoque/entradas/route.ts`
- Modify: `src/app/api/estoque/movimentos/route.ts`
- Modify: `src/app/api/estoque/saldos/route.ts`
- Modify: `src/app/api/produtos/route.ts`
- Modify: `src/app/api/produtos/[id]/route.ts`
- Modify: `src/app/api/produtos/[id]/ficha/route.ts`
- Modify: `src/app/api/produtos/[id]/custo/route.ts`
- Modify: `src/app/api/promocoes/route.ts`
- Modify: `src/app/api/promocoes/[id]/route.ts`
- Modify: `src/app/api/dashboard/route.ts`
- Modify: `src/app/api/vendas/route.ts`
- Test: `src/lib/auth-cors.test.ts`
- Test: API route tests added only for changed error mapping boundaries

**Interfaces:**
- Consumes async services from Tasks 3 and 4.
- Produces the same HTTP status codes and JSON structures currently consumed by React Query hooks/components.

- [ ] **Step 1: Write failing authentication adapter/config tests**

Assert Better Auth receives Drizzle provider `pg`, trusted origins include the configured public URL, and server environment validation rejects missing authentication secret in production mode.

- [ ] **Step 2: Run the authentication test to verify it fails**

Run: `npx tsx --test src/lib/auth-cors.test.ts`

Expected: FAIL because the adapter is still configured for SQLite.

- [ ] **Step 3: Configure Better Auth for PostgreSQL**

Set Drizzle adapter provider to `pg`; retain table mapping, email/password policy, session configuration and trusted-origin behavior. Do not add Supabase Auth.

- [ ] **Step 4: Await service calls in every affected route**

Update routes to await database and service operations, retaining request schemas, authorization checks, error mapping and response payloads. Do not change client hook contracts.

- [ ] **Step 5: Add API regression tests for transaction errors**

Cover a sale/command route failure that surfaces an existing domain error and verify its status/payload remain unchanged rather than becoming a 500.

- [ ] **Step 6: Run auth and route regression tests to verify they pass**

Run: `npx tsx --test src/lib/auth-cors.test.ts src/lib/pdv-checkout.test.ts src/hooks/use-comandas.test.ts src/hooks/use-estoque.test.ts src/hooks/use-produtos.test.ts`

Expected: PASS.

### Task 6: Remove SQLite runtime/test dependencies and complete PostgreSQL validation

**Files:**
- Modify: `src/test/create-test-db.ts`
- Modify: `src/db/seed.ts`
- Modify: `src/db/seed-demo.ts`
- Modify: every remaining `src/**/*.test.ts` that imports `better-sqlite3` or `drizzle-orm/better-sqlite3`
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `README.md`
- Modify: `DEMO.md`

**Interfaces:**
- Produces `createTestDb()` as an async PostgreSQL test fixture requiring `TEST_DATABASE_URL`.
- Produces PostgreSQL-only runtime dependencies and documentation.

- [ ] **Step 1: Make the remaining test fixture fail closed without `TEST_DATABASE_URL`**

Add/adjust a test that verifies no test falls back to `DATABASE_URL` or SQLite when the dedicated URL is absent.

- [ ] **Step 2: Replace the common fixture and migrate remaining tests**

Make `createTestDb()` return an async fixture that applies the PostgreSQL baseline once, truncates application tables with `RESTART IDENTITY CASCADE` between cases, and closes its `postgres` client. Update all callers to `await` it.

- [ ] **Step 3: Convert seeds to PostgreSQL or remove demo-only SQLite execution**

Make seed scripts use the PostgreSQL runtime and require an explicit database URL. Remove/refuse the old SQLite-only demo seed path so no command can recreate or mutate a SQLite runtime database.

- [ ] **Step 4: Remove SQLite packages and references**

Remove `better-sqlite3` and its type package only after no runtime/test import remains. Keep archival `.db` files ignored and untouched.

- [ ] **Step 5: Run the complete automated suite against the isolated PostgreSQL test project**

Run: `npm.cmd run test:postgres`

Expected: all tests pass with zero connection to production.

- [ ] **Step 6: Run static validation**

Run: `npx tsc --noEmit`, `npm.cmd run lint`, `git diff --check`, and `npm.cmd run build`.

Expected: all commands exit 0. Record any environment limitation instead of suppressing it.

### Task 7: Provision Supabase and Vercel pre-production without production cutover

**Files:**
- Modify: `README.md`
- Modify: `DEMO.md`
- Create: `docs/deploy/supabase-vercel-runbook.md`
- Create: `vercel.json` only if Vercel configuration cannot be expressed through its dashboard/settings

**Interfaces:**
- Consumes `DATABASE_URL`, `TEST_DATABASE_URL`, Better Auth URL/secret values supplied by the user in service dashboards.
- Produces a reproducible manual runbook and a verified preview deployment.

- [ ] **Step 1: Document secret and project setup without storing values**

Describe creation of two Supabase projects: isolated test and production. Specify that the Vercel preview uses a non-production database and that production values are stored only in Vercel environment settings.

- [ ] **Step 2: Apply the PostgreSQL baseline to the test project**

Run: `npm.cmd run db:migrate:postgres` with only `TEST_DATABASE_URL`/test project connection configured.

Expected: baseline applies once and creates no local SQLite files.

- [ ] **Step 3: Execute full tests and verify preview prerequisites**

Run the Task 6 suite, build, and a local startup using a non-production PostgreSQL URL. Confirm first-admin signup, login and one representative cash/sale/command sequence.

- [ ] **Step 4: Configure Vercel preview and inspect logs**

With the user present for account/secret actions, configure preview `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and `NEXT_PUBLIC_BETTER_AUTH_URL`. Deploy preview only and verify no secret is exposed in client output.

- [ ] **Step 5: Stop for production approval**

Present preview URL, test/build results, migrations applied, known limitations and rollback instructions. Do not create a production deployment or first operational user without explicit approval.

## Plan Self-Review

- **Spec coverage:** Tasks 1–2 establish PostgreSQL configuration/schema; Tasks 3–4 preserve atomic operational behavior; Task 5 preserves route/auth contracts; Task 6 completes test/runtime removal; Task 7 isolates provisioning and publication.
- **Review focus coverage:** Task 4 covers idempotency and rollback; Task 1 and Task 6 protect database URLs; Task 4 validates payment behavior; Task 2/Task 4 cover timestamp-dependent calculations.
- **Type consistency:** `DB` and `PostgresTransaction` originate in Task 1, schema exports in Task 2, and all service/route consumers are converted only after those interfaces exist.
- **Scope:** No task imports SQLite data, changes screens, or deploys production automatically.
