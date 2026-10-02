# PDV Integrado Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrar estoque por apresentações, copões com ficha técnica, rateio entre clientes, comandas com saldo, caixa diário e resultado mensal ao PDV existente.

**Architecture:** Novas operações serão gravadas em um núcleo transacional único: um consumo gera movimentos físicos, rateios geram pagamentos imediatos ou débitos em comandas, e recebimentos pertencem ao caixa aberto. O histórico existente será preservado como legado, enquanto o novo estoque começa zerado e passa a ser calculado exclusivamente pelo livro de movimentos.

**Tech Stack:** Next.js 15 App Router, React 18, TypeScript, Drizzle ORM, SQLite/better-sqlite3, TanStack Query, Zod, React Hook Form, TailwindCSS.

**Spec:** `docs/superpowers/specs/2026-10-01-pdv-integrado-design.md`

## Global Constraints

- Preservar produtos, vendas, comandas, autenticação, promoções e comportamento visual existentes.
- Não migrar nem inferir saldos ou movimentos do estoque anterior; o novo estoque inicia zerado.
- Usar centavos inteiros em todos os novos registros financeiros.
- Usar `America/Sao_Paulo` para determinar a data operacional do caixa.
- Recalcular preços, rateios, conversões e saldos no servidor.
- Gravar consumo, rateio, recebimento, lançamentos de comanda e estoque em uma transação SQLite.
- Proteger todas as novas rotas com a mesma verificação de sessão usada pelas APIs atuais.
- Não executar testes, builds, migrações ou validações sem autorização explícita do usuário.
- Não incluir em commits as alterações preexistentes em `src/app/api/auth/[...all]/route.ts` ou os logs removidos.

## Review Focus

- Reenvio da mesma finalização após timeout deve retornar o resultado original, sem duplicar estoque ou recebimento.
- Rateio de valores não divisíveis igualmente deve conservar todos os centavos e atribuir o resto à última parte.
- Estoque aberto insuficiente deve exigir confirmação antes de abrir embalagem; recusar a confirmação não pode gravar nada.
- Estorno de item parcialmente pago não pode deixar a comanda com saldo credor; deve exigir estorno do recebimento primeiro.
- Virada de dia com caixa anterior aberto deve bloquear um novo caixa sem transferir recebimentos para a data errada.

---

### Task 1: Schema aditivo, migração e contratos compartilhados

**Files:**
- Modify: `src/db/schema.ts`
- Create: `src/db/migrations/0003_pdv_integrado.sql`
- Modify/Create: `src/db/migrations/meta/_journal.json`, `src/db/migrations/meta/0003_snapshot.json`
- Modify: `src/types/index.ts`
- Create: `src/test/create-test-db.ts`
- Create: `src/db/schema-contract.test.ts`

**Interfaces:**
- Produces: `UnidadeApresentacao`, `TipoEstoque`, `TipoSaldoEstoque`, `DestinoRateio`, `StatusCaixa`, `TipoLancamentoComanda` and Drizzle models consumed by every later task.
- Produces tables: `cliente`, `produto_apresentacao`, `ficha_tecnica_item`, `movimento_estoque`, `caixa_sessao`, `consumo`, `consumo_item`, `consumo_item_ingrediente`, `comanda_lancamento`, `rateio`, `recebimento`, `recebimento_parcela`, `compra_estoque`, `compra_estoque_item`, `despesa`.
- Produces: `createTestDb()` for isolated in-memory migration and service tests.

- [ ] **Step 1: Write the migration contract test**

```ts
test("preserva catalogo e inicia o novo estoque zerado", () => {
  assert.equal(produtoMigrado.nome, "Cerveja Pilsen 600ml");
  assert.equal(movimentosDoProduto.length, 0);
});

test("converte comandas abertas em saldo legado sem movimento de estoque", () => {
  assert.equal(saldoComandaCentavos, 2590);
  assert.equal(movimentosDaComanda.length, 0);
});
```

- [ ] **Step 2: Define the additive schema**

Add `marca`, `tipoEstoque`, `conteudoEmbalagemMl` and `volumeDoseMl` to `produto`; add nullable `clienteId` to `comanda`. Use integer cent fields for new money tables, signed integer base quantities for stock movements, unique `consumo.idempotencyKey`, and unique `caixaSessao.dataOperacional`.

- [ ] **Step 3: Define presentation conversion fields**

`produto_apresentacao` must contain `unidade` (`ml|litro|unidade|caixa|dose`), `tipoSaldo` (`unidades_fechadas|volume_aberto_ml`), `fatorBase`, `ativo` and a product FK. `caixa` uses units per box; `litro` uses 1000 ml; `dose` uses the product-specific ml value.

- [ ] **Step 4: Create the migration and legacy backfill**

Keep existing rows. Create one migrated client for each open legacy comanda, add a `debito` ledger entry equal to the existing total, and mark the origin as `saldo_legado`. Do not create historical stock movements. Closed legacy comandas remain nullable-client history rows.

- [ ] **Step 5: Export API-safe TypeScript contracts**

Expose money as integer `valorCentavos` internally and formatted real values only at the UI boundary. Add discriminated response types for `CAIXA_FECHADO`, `RATEIO_INVALIDO`, `ABERTURA_EMBALAGEM_NECESSARIA`, `ESTOQUE_NEGATIVO_CONFIRMAR` and `OPERACAO_REPETIDA`.

- [ ] **Step 6: Verification gate**

Run only if authorized: `npx tsx --test src/db/schema-contract.test.ts`.
Expected: migration preserves legacy records, creates the open-comanda debit and leaves stock movement tables empty.

- [ ] **Step 7: Commit this task only**

Commit message: `feat: add integrated pdv data model`.

---

### Task 2: Pure domain rules for money, stock and business dates

**Files:**
- Create: `src/lib/domain/money.ts`
- Create: `src/lib/domain/inventory.ts`
- Create: `src/lib/domain/business-date.ts`
- Create: `src/lib/domain/money.test.ts`
- Create: `src/lib/domain/inventory.test.ts`
- Create: `src/lib/domain/business-date.test.ts`

**Interfaces:**
- Consumes: enums and input types from Task 1.
- Produces: `dividirIgualmente(totalCentavos, partes)`, `validarRateio(totalCentavos, partes)`, `converterApresentacao(apresentacao, quantidade)`, `planejarConsumoEstoque(input)` and `dataOperacional(date)`.

- [ ] **Step 1: Write rateio and rounding tests**

```ts
assert.deepEqual(dividirIgualmente(1000, 3), [333, 333, 334]);
assert.throws(() => validarRateio(1000, [500, 499]), /R\$ 10,00/);
```

- [ ] **Step 2: Implement cent-safe rateio rules**

Reject zero/negative parts and totals that differ from the item subtotal. Assign integer-division remainder to the final part.

- [ ] **Step 3: Write inventory conversion and opening tests**

```ts
assert.equal(converterApresentacao(caixaDe12, 1), 12);
assert.equal(converterApresentacao(doseDe50Ml, 2), 100);
assert.deepEqual(planejarConsumoEstoque({ fechadas: 5, abertoMl: 20, consumoMl: 50, embalagemMl: 1000 }).confirmacoes, ["abrir_embalagem"]);
```

- [ ] **Step 4: Implement inventory planning without database access**

Return planned signed movements, packages that need confirmation to open, and products that need negative-stock confirmation. Never mutate balances inside this function.

- [ ] **Step 5: Write and implement timezone tests**

Assert that `2026-10-02T02:30:00Z` maps to `2026-10-01` in `America/Sao_Paulo`; use `Intl.DateTimeFormat`, not the server's local timezone.

- [ ] **Step 6: Verification gate**

Run only if authorized: `npx tsx --test src/lib/domain/*.test.ts`.
Expected: all pure domain tests pass.

- [ ] **Step 7: Commit this task only**

Commit message: `feat: add pdv domain rules`.

---

### Task 3: Product presentations, technical sheets and stock ledger

**Files:**
- Create: `src/lib/services/inventory-service.ts`, `src/lib/services/purchase-service.ts`
- Modify: `src/app/api/produtos/route.ts`, `src/app/api/produtos/[id]/route.ts`
- Create: `src/app/api/produtos/[id]/ficha/route.ts`
- Create: `src/app/api/estoque/saldos/route.ts`, `src/app/api/estoque/movimentos/route.ts`, `src/app/api/estoque/entradas/route.ts`, `src/app/api/estoque/ajustes/route.ts`
- Modify: `src/components/produtos/produto-form.tsx`, `src/components/produtos/produto-table.tsx`
- Create: `src/app/(dashboard)/estoque/page.tsx`, `src/hooks/use-estoque.ts`
- Create: `src/components/estoque/stock-summary.tsx`, `src/components/estoque/stock-entry-form.tsx`, `src/components/estoque/stock-adjustment-form.tsx`, `src/components/estoque/stock-movement-table.tsx`, `src/components/estoque/presentation-form.tsx`, `src/components/estoque/technical-sheet-form.tsx`
- Create: `src/lib/services/inventory-service.test.ts`

**Interfaces:**
- Consumes: `converterApresentacao` and `planejarConsumoEstoque` from Task 2.
- Produces: `obterSaldos(produtoIds)`, `registrarEntrada(input, tx)`, `registrarAjuste(input, tx)`, `registrarTransferenciaParaAberto(produtoId, quantidadeEmbalagens, tx)` and `registrarMovimentos(movimentos, tx)`.

- [ ] **Step 1: Write stock-ledger service tests**

```ts
assert.deepEqual(await saldo(whiskyId), { unidadesFechadas: 5, volumeAbertoMl: 0 });
await registrarTransferenciaParaAberto(whiskyId, 1, tx);
assert.deepEqual(await saldo(whiskyId), { unidadesFechadas: 4, volumeAbertoMl: 1000 });
```

Also test selling one 12-unit box from 13 units leaves 1, adjustment requires a non-empty reason, and a purchase creates stock movements plus a linked monthly purchase record.

- [ ] **Step 2: Expand product validation and CRUD**

Support brand, stock type, package volume, dose volume and active presentations. Require package ml for liquid products, dose ml when dose is active, and positive conversion factors.

- [ ] **Step 3: Implement technical-sheet CRUD**

Prepared products accept liquid ingredients only, positive integer ml quantities, no self-reference, and no duplicate ingredient rows.

- [ ] **Step 4: Implement stock APIs**

`saldos` returns closed units and open ml separately; `entradas` distinguishes `saldo_inicial` from `compra`; purchase requires total cost; `ajustes` requires reason; `movimentos` supports product and date filters.

- [ ] **Step 5: Build product and stock UI**

Add brand, stock mode, presentations, configurable dose and technical-sheet editor to Products. Build stock cards/table, initial count, purchase entry, manual adjustment and movement history without replacing existing product search behavior.

- [ ] **Step 6: Verification gate**

Run only if authorized: `npx tsx --test src/lib/services/inventory-service.test.ts`.
Expected: conversions, transfers, entries and signed balances pass.

- [ ] **Step 7: Commit this task only**

Commit message: `feat: add presentations and stock ledger`.

---

### Task 4: Daily cash register, expenses and monthly result

**Files:**
- Create: `src/lib/services/cash-register-service.ts`, `src/lib/services/finance-service.ts`
- Create: `src/app/api/caixa/atual/route.ts`, `src/app/api/caixa/abrir/route.ts`, `src/app/api/caixa/fechar/route.ts`
- Create: `src/app/api/despesas/route.ts`, `src/app/api/financeiro/resumo/route.ts`
- Create: `src/app/(dashboard)/caixa/page.tsx`, `src/app/(dashboard)/financeiro/page.tsx`
- Create: `src/components/caixa/cash-open-form.tsx`, `src/components/caixa/cash-close-form.tsx`, `src/components/caixa/cash-summary.tsx`
- Create: `src/components/financeiro/expense-form.tsx`, `src/components/financeiro/expense-table.tsx`, `src/components/financeiro/monthly-summary.tsx`, `src/components/financeiro/pending-commands.tsx`
- Create: `src/hooks/use-caixa.ts`, `src/hooks/use-financeiro.ts`
- Create: `src/lib/services/cash-register-service.test.ts`

**Interfaces:**
- Consumes: `dataOperacional` from Task 2 and financial tables from Task 1.
- Produces: `obterCaixaAtual()`, `exigirCaixaAberto(tx)`, `abrirCaixa(fundoInicialCentavos)`, `fecharCaixa(valorContadoCentavos, observacao?)` and `obterResumoMensal(anoMes)`.

- [ ] **Step 1: Write cash-session tests**

```ts
await assert.rejects(() => abrirSegundoCaixaNaMesmaData(), /já existe/);
await assert.rejects(() => abrirComAnteriorAberto(), /feche o caixa anterior/);
assert.equal(fechamento.esperadoDinheiroCentavos, fundo + recebimentosLiquidosDinheiro);
```

- [ ] **Step 2: Implement cash register APIs and service**

Create one row per business date. Closing snapshots totals by payment method, counted cash, expected cash and difference; pending comandas are not blockers.

- [ ] **Step 3: Implement expense and monthly-summary APIs**

Expenses are realized records only. Monthly result equals received amounts minus general expenses minus stock purchases. Opening float and unpaid command balances stay outside revenue.

- [ ] **Step 4: Build Caixa and Financeiro screens**

Create opening gate, live totals, close confirmation, realized-expense CRUD, monthly filters and separate pending-command total. Expenses do not change physical expected cash.

- [ ] **Step 5: Verification gate**

Run only if authorized: `npx tsx --test src/lib/services/cash-register-service.test.ts`.
Expected: one-day uniqueness, overnight blocking, close snapshots and monthly math pass.

- [ ] **Step 6: Commit this task only**

Commit message: `feat: add daily cash and monthly finance`.

---

### Task 5: Atomic consumption, rateio and stock engine

**Files:**
- Create: `src/lib/services/sales-service.ts`
- Rewrite: `src/app/api/vendas/route.ts` POST path while preserving legacy GET behavior
- Modify: `src/lib/services/promotion-service.ts`
- Create: `src/lib/services/sales-service.test.ts`

**Interfaces:**
- Consumes: stock, cash and money services from Tasks 2–4.
- Produces: `finalizarConsumo(input: FinalizarConsumoInput): Promise<FinalizarConsumoResult>`.

`FinalizarConsumoInput` contains `idempotencyKey`, items (`produtoId`, `apresentacaoId`, `quantidade`), item rateios (`destino`, `valorCentavos`, existing `comandaId` or inline `novoCliente`), payment parcels, and explicit confirmations for opening packages and allowing negative stock.

- [ ] **Step 1: Write atomic-sale tests**

```ts
assert.equal(resultado.movimentosFisicos.filter(m => m.origem === "consumo").length, 1);
assert.equal(await saldoComanda(novaComandaId), 500);
assert.equal(await totalRecebido(caixaId), 500);
```

Cover repeated idempotency key, 3-way cent division, opening confirmation refusal, negative-stock confirmation, and forced failure after payment insertion rolling back every row.

- [ ] **Step 2: Implement server-side item pricing**

Resolve products and active presentations from the database. Apply automatic promotions first. Prorate any order-level manual discount across item subtotals by value, with cent remainder on the final item, before validating rateios.

- [ ] **Step 3: Implement the confirmation handshake**

First request may return HTTP 409 with required package openings and/or negative products. Only matching explicit confirmations allow the transaction to continue; never open packages silently.

- [ ] **Step 4: Implement the atomic transaction**

Require open cash, create consumption and immutable item/recipe snapshots, create stock movements, create immediate receipt/payment parcels, create or reuse clients/comandas, and add command debit entries. Return the prior result for an already completed idempotency key.

- [ ] **Step 5: Preserve receipt compatibility**

Map the new result to the current receipt modal contract while adding rateio and mixed-payment details. Legacy GET results keep their existing shape.

- [ ] **Step 6: Verification gate**

Run only if authorized: `npx tsx --test src/lib/services/sales-service.test.ts`.
Expected: all atomicity, confirmation, rounding and idempotency scenarios pass.

- [ ] **Step 7: Commit this task only**

Commit message: `feat: add atomic sales and customer split`.

---

### Task 6: Customer accounts, command receipts and reversals

**Files:**
- Create: `src/app/api/clientes/route.ts`
- Modify: `src/app/api/comandas/route.ts`, `src/app/api/comandas/[id]/route.ts`, `src/app/api/comandas/[id]/items/route.ts`
- Create: `src/app/api/comandas/[id]/recebimentos/route.ts`
- Modify: `src/hooks/use-comandas.ts`, `src/types/index.ts`
- Create: `src/lib/services/command-service.ts`, `src/lib/services/command-service.test.ts`

**Interfaces:**
- Consumes: `finalizarConsumo` for adding served items and cash service for receipts.
- Produces: `criarClienteEComanda`, `obterExtratoComanda`, `receberComanda`, `estornarRecebimento`, `removerCobranca` and `cancelarComanda`.

- [ ] **Step 1: Write command-balance tests**

```ts
assert.equal(await saldoComanda(id), debitos - creditos);
assert.equal((await receberComanda(id, 1000)).status, "aberta");
assert.equal((await receberComanda(id, saldoRestante)).status, "fechada");
```

Test overpayment rejection and reject removal/cancellation when it would make credits exceed remaining debits.

- [ ] **Step 2: Implement customer search and inline creation**

Normalize names for search only; do not merge clients automatically. Phone is optional. A new command created during rateio and its first debit belong to the same transaction.

- [ ] **Step 3: Route command item creation through the sales engine**

Adding a product to a command creates a consumption, stock movement and full-value command debit immediately. It requires an open cash session even though no money is received yet.

- [ ] **Step 4: Implement partial/mixed receipts and reversals**

Receipt parcels must sum to the received value. Close only at zero balance. Removal reverses the original stock movement and command debit; require payment reversal first when removal would create credit.

- [ ] **Step 5: Verification gate**

Run only if authorized: `npx tsx --test src/lib/services/command-service.test.ts`.
Expected: partial payment, settlement, cancellation and reversal invariants pass.

- [ ] **Step 6: Commit this task only**

Commit message: `feat: add customer command ledger`.

---

### Task 7: PDV interaction, split modal and responsive navigation

**Files:**
- Create: `src/components/pdv/split-sale-modal.tsx`, `src/components/pdv/payment-parts.tsx`, `src/components/pdv/stock-confirmation-modal.tsx`
- Modify: `src/components/pdv/quick-sale.tsx`, `src/components/pdv/comanda-detail.tsx`, `src/components/pdv/product-selector.tsx`, `src/components/pdv/receipt-modal.tsx`
- Modify: `src/app/(dashboard)/pdv/page.tsx`, `src/app/(dashboard)/pdv/rapido/page.tsx`
- Modify: `src/components/layout/sidebar.tsx`, `src/components/layout/bottom-nav.tsx`
- Modify: `src/hooks/use-vendas.ts`

**Interfaces:**
- Consumes: new sale, command, stock and cash API contracts.
- Produces: one checkout flow used by quick sale and command operations.

- [ ] **Step 1: Add the cash-state gate**

Both PDV routes must display open/closed status. Without an open session, replace sale actions with a link/action to open Caixa. After daily close, keep browsing/history available but disable mutations.

- [ ] **Step 2: Build the split modal**

Default to equal parts, allow cent-safe manual edits, and require a destination for every part. Inline customer creation requires name and accepts optional phone. Keep cart state when modals open or an API confirmation is requested.

- [ ] **Step 3: Build mixed-payment entry**

Support money, PIX and card parcels. Money accepts tendered value and displays change; the parcel credited to the sale remains the owed value, not the tendered amount.

- [ ] **Step 4: Handle stock confirmations**

On 409, show each package that must be opened and each product that will go negative. Resubmit the same idempotency key with only the confirmations accepted by the owner.

- [ ] **Step 5: Update command detail and receipt**

Replace `Finalizar Venda` with `Receber`; show ledger, partial payments, remaining balance and automatic settlement. Receipt shows split destinations and mixed payment without exposing internal IDs.

- [ ] **Step 6: Add navigation**

Desktop sidebar gains Estoque, Caixa and Financeiro. Mobile bottom navigation gains `Mais`, opening those three destinations without removing PDV, Venda Rápida, Histórico or Produtos.

- [ ] **Step 7: Manual verification gate**

Only if authorized, exercise desktop and mobile flows for normal sale, split sale, inline command creation, package-opening confirmation and partial receipt.

- [ ] **Step 8: Commit this task only**

Commit message: `feat: integrate split checkout into pdv`.

---

### Task 8: Unified history, demo data and compatibility finish

**Files:**
- Modify: `src/app/(dashboard)/historico/page.tsx`, `src/app/(dashboard)/comandas/page.tsx`
- Modify: `src/db/seed.ts`, `src/db/seed-demo.ts`
- Modify: `README.md`, `DEMO.md`
- Create: `src/lib/services/history-service.ts`, `src/lib/services/history-service.test.ts`

**Interfaces:**
- Consumes: all new ledger models and legacy venda/comanda rows.
- Produces: `listarHistorico(filtros)` and final demo reset data covering all new flows.

- [ ] **Step 1: Write unified-history tests**

```ts
assert.equal(resultado.find(x => x.origem === "legado")?.totalCentavos, 2500);
assert.equal(resultado.find(x => x.origem === "novo")?.totalCentavos, 1800);
```

Assert that legacy rows remain visible, legacy rows never create stock reversals, and new command receipts appear on receipt date rather than consumption date.

- [ ] **Step 2: Implement the history adapter**

Return legacy and new records in one stable view, label missing legacy payment details as `não informado`, and keep existing date/status filters.

- [ ] **Step 3: Update seeds without deleting real data**

Production seed remains additive. Demo seed may recreate only the configured demo database and must include unit stock, one liquid with configurable dose, one prepared copão, an open cash session example, expenses and split-command history.

- [ ] **Step 4: Document setup and migration**

Document the required backup, migration command, initial stock count, daily opening, package-opening confirmation and monthly result semantics. Do not execute migration or reset commands without explicit authorization.

- [ ] **Step 5: Final verification gate**

Only if authorized, run targeted tests, then `npm.cmd run build`, apply migration to a copied demo database, and complete the acceptance scenarios from the spec.

- [ ] **Step 6: Commit this task only**

Commit message: `feat: complete integrated pdv workflow`.
