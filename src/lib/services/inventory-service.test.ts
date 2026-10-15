import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createPostgresTestDb } from "../../test/create-postgres-test-db";
import { compraEstoque, compraEstoqueItem, movimentoEstoque, produto, produtoApresentacao } from "../../db/schema.postgres";
import { obterSaldos, registrarAjuste, registrarContagem, registrarEntrada, registrarMovimentos, registrarTransferenciaParaAberto } from "./inventory-service";
import { registrarCompra } from "./purchase-service";
import { converterApresentacao, planejarConsumoEstoque } from "../domain/inventory";

async function fixture() {
  const context = await createPostgresTestDb();
  const [whisky] = await context.db.insert(produto).values({ nome: "Whisky", preco: 120, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000 }).returning();
  const [dose] = await context.db.insert(produtoApresentacao).values({ produtoId: whisky.id, nome: "Dose 50 ml", unidade: "dose", tipoSaldo: "volume_aberto_ml", fatorBase: 50 }).returning();
  const [garrafa] = await context.db.insert(produtoApresentacao).values({ produtoId: whisky.id, nome: "Garrafa", unidade: "unidade", tipoSaldo: "unidades_fechadas", fatorBase: 1 }).returning();
  return { ...context, whisky, dose, garrafa };
}

test("contagem registra só a diferença do saldo atual e mantém os movimentos anteriores", async () => {
  const f = await fixture();
  try {
    await f.db.transaction(async (tx) => registrarEntrada({ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 5, tipo: "saldo_inicial" }, tx));
    const original = (await f.db.select().from(movimentoEstoque))[0];
    const ajuste = await f.db.transaction(async (tx) => registrarContagem({ produtoId: f.whisky.id, tipoSaldo: "unidades_fechadas", quantidadeContada: 3, motivo: "Inventário" }, tx));
    assert.equal(ajuste?.quantidadeBase, -2);
    assert.equal((await obterSaldos([f.whisky.id], f.db))[f.whisky.id].unidadesFechadas, 3);
    assert.deepEqual((await f.db.select().from(movimentoEstoque))[0], original);
    assert.equal(await f.db.transaction(async (tx) => registrarContagem({ produtoId: f.whisky.id, tipoSaldo: "unidades_fechadas", quantidadeContada: 3, motivo: "Recontagem" }, tx)), null);
    assert.equal((await f.db.select().from(movimentoEstoque)).length, 2);
  } finally { await f.close(); }
});

test("contagem rejeita negativo, motivo vazio e volume para produto por unidade", async () => {
  const f = await fixture();
  try {
    const [cerveja] = await f.db.insert(produto).values({ nome: "Cerveja", preco: 8, tipoEstoque: "unidade" }).returning();
    const input = { produtoId: cerveja.id, tipoSaldo: "unidades_fechadas" as const, quantidadeContada: 0, motivo: "Inventário" };
    await assert.rejects(() => f.db.transaction(async (tx) => registrarContagem({ ...input, quantidadeContada: -1 }, tx)), /contada/i);
    await assert.rejects(() => f.db.transaction(async (tx) => registrarContagem({ ...input, motivo: " " }, tx)), /motivo/i);
    await assert.rejects(() => f.db.transaction(async (tx) => registrarContagem({ ...input, tipoSaldo: "volume_aberto_ml" }, tx)), /volume/i);
    assert.equal((await f.db.select().from(movimentoEstoque)).length, 0);
  } finally { await f.close(); }
});

test("saldo começa zerado e a abertura transfere uma garrafa para volume aberto", async () => {
  const f = await fixture();
  try {
    assert.deepEqual((await obterSaldos([f.whisky.id], f.db))[f.whisky.id], { unidadesFechadas: 0, volumeAbertoMl: 0 });
    await f.db.transaction(async (tx) => registrarEntrada({ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 5, tipo: "saldo_inicial" }, tx));
    assert.deepEqual((await obterSaldos([f.whisky.id], f.db))[f.whisky.id], { unidadesFechadas: 5, volumeAbertoMl: 0 });
    await f.db.transaction(async (tx) => registrarTransferenciaParaAberto(f.whisky.id, 1, tx));
    assert.deepEqual((await obterSaldos([f.whisky.id], f.db))[f.whisky.id], { unidadesFechadas: 4, volumeAbertoMl: 1000 });
    assert.equal((await f.db.select().from(movimentoEstoque)).length, 3);
  } finally { await f.close(); }
});

test("uma venda de caixa com doze unidades consome doze de treze", async () => {
  const f = await fixture();
  try {
    const [cerveja] = await f.db.insert(produto).values({ nome: "Cerveja", preco: 8, tipoEstoque: "unidade" }).returning();
    const [caixa] = await f.db.insert(produtoApresentacao).values({ produtoId: cerveja.id, nome: "Caixa 12", unidade: "caixa", tipoSaldo: "unidades_fechadas", fatorBase: 12 }).returning();
    const [unidade] = await f.db.insert(produtoApresentacao).values({ produtoId: cerveja.id, nome: "Unidade", unidade: "unidade", tipoSaldo: "unidades_fechadas", fatorBase: 1 }).returning();
    await f.db.transaction(async (tx) => {
      await registrarEntrada({ produtoId: cerveja.id, apresentacaoId: unidade.id, quantidade: 13, tipo: "saldo_inicial" }, tx);
      await registrarMovimentos([{ produtoId: cerveja.id, tipoSaldo: "unidades_fechadas", quantidadeBase: -converterApresentacao(caixa, 1), tipoMovimento: "venda" }], tx);
    });
    assert.deepEqual((await obterSaldos([cerveja.id], f.db))[cerveja.id], { unidadesFechadas: 1, volumeAbertoMl: 0 });
  } finally { await f.close(); }
});

test("plano com confirmação pendente não é persistido", async () => {
  const f = await fixture();
  try {
    const plano = planejarConsumoEstoque({ produtoId: f.whisky.id, modo: "volume", unidadesFechadas: 1, volumeAbertoMl: 0, consumoMl: 50, embalagemMl: 1000, confirmarAbertura: false, permitirNegativo: false, tipoMovimentoConsumo: "venda" });
    await assert.rejects(() => f.db.transaction(async (tx) => registrarMovimentos(plano, tx)), /confirmações/i);
    assert.equal((await f.db.select().from(movimentoEstoque)).length, 0);
  } finally { await f.close(); }
});

test("erro após gravar movimento desfaz todo o lote de estoque", async () => {
  const f = await fixture();
  try {
    await assert.rejects(() => f.db.transaction(async (tx) => {
      await registrarMovimentos([{ produtoId: f.whisky.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 2, tipoMovimento: "saldo_inicial" }], tx);
      throw new Error("falha posterior");
    }), /falha posterior/i);
    assert.equal((await f.db.select().from(movimentoEstoque)).length, 0);
  } finally { await f.close(); }
});

test("ajuste sem motivo é recusado e não grava movimento", async () => {
  const f = await fixture();
  try {
    await assert.rejects(() => f.db.transaction(async (tx) => registrarAjuste({ produtoId: f.whisky.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 2, motivo: "  " }, tx)), /motivo/i);
    assert.equal((await f.db.select().from(movimentoEstoque)).length, 0);
  } finally { await f.close(); }
});

test("compra registra itens, custo mensal e movimento vinculado; saldo inicial não cria compra", async () => {
  const f = await fixture();
  try {
    await f.db.transaction(async (tx) => {
      await registrarEntrada({ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 2, tipo: "saldo_inicial" }, tx);
      await registrarCompra({ idempotencyKey: "compra-1", data: "2026-10-02", custoTotalCentavos: 45000, observacao: "Fornecedor", itens: [{ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 3 }] }, tx);
    });
    const compras = await f.db.select().from(compraEstoque);
    const itens = await f.db.select().from(compraEstoqueItem);
    const movimentos = await f.db.select().from(movimentoEstoque).where(eq(movimentoEstoque.tipoMovimento, "compra"));
    assert.equal(compras.length, 1);
    assert.equal(compras[0].custoTotalCentavos, 45000);
    assert.equal(itens.length, 1);
    assert.equal(itens[0].quantidadeBase, 3);
    assert.equal(movimentos.length, 1);
    assert.equal(movimentos[0].origemTipo, "compra_estoque");
    assert.equal(movimentos[0].origemId, compras[0].id);
    assert.deepEqual((await obterSaldos([f.whisky.id], f.db))[f.whisky.id], { unidadesFechadas: 5, volumeAbertoMl: 0 });
  } finally { await f.close(); }
});

test("lote de movimentos que estoura saldo agregado é rejeitado integralmente", async () => {
  const f = await fixture();
  try {
    await f.db.transaction(async (tx) => registrarMovimentos([{ produtoId: f.whisky.id, tipoSaldo: "unidades_fechadas", quantidadeBase: Number.MAX_SAFE_INTEGER - 1, tipoMovimento: "saldo_inicial" }], tx));
    await assert.rejects(() => f.db.transaction(async (tx) => registrarMovimentos([
      { produtoId: f.whisky.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 1, tipoMovimento: "ajuste" },
      { produtoId: f.whisky.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 1, tipoMovimento: "ajuste" },
    ], tx)), /inteiro seguro|limite/i);
    assert.equal((await f.db.select().from(movimentoEstoque)).length, 1);
  } finally { await f.close(); }
});

test("repetir a compra com a mesma chave retorna a compra sem duplicar estoque", async () => {
  const f = await fixture();
  try {
    const input = { idempotencyKey: "compra-retry-1", data: "2026-10-02", custoTotalCentavos: 45000, itens: [{ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 3 }] };
    const primeira = await f.db.transaction(async (tx) => registrarCompra(input, tx));
    const segunda = await f.db.transaction(async (tx) => registrarCompra(input, tx));
    assert.equal(segunda.id, primeira.id);
    assert.equal(segunda.requestFingerprint, primeira.requestFingerprint);
    assert.ok(primeira.requestFingerprint);
    assert.equal((await f.db.select().from(compraEstoque)).length, 1);
    assert.equal((await f.db.select().from(compraEstoqueItem)).length, 1);
    assert.equal((await f.db.select().from(movimentoEstoque)).length, 1);
    assert.equal((await obterSaldos([f.whisky.id], f.db))[f.whisky.id].unidadesFechadas, 3);
  } finally { await f.close(); }
});

test("chave existente não encobre data, custo ou item inválido", async () => {
  const f = await fixture();
  try {
    const input = { idempotencyKey: "compra-validada", data: "2026-10-02", custoTotalCentavos: 45000, itens: [{ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 3 }] };
    await f.db.transaction(async (tx) => registrarCompra(input, tx));
    await assert.rejects(() => f.db.transaction(async (tx) => registrarCompra({ ...input, data: "2026-02-30" }, tx)), /data/i);
    await assert.rejects(() => f.db.transaction(async (tx) => registrarCompra({ ...input, custoTotalCentavos: 0 }, tx)), /custo/i);
    await assert.rejects(() => f.db.transaction(async (tx) => registrarCompra({ ...input, itens: [{ ...input.itens[0], quantidade: 0 }] }, tx)), /quantidade|item/i);
    assert.equal((await f.db.select().from(compraEstoque)).length, 1);
  } finally { await f.close(); }
});

test("mesma chave com payload diferente gera conflito e não altera a compra", async () => {
  const f = await fixture();
  try {
    const input = { idempotencyKey: "compra-conflito", data: "2026-10-02", custoTotalCentavos: 45000, observacao: "Fornecedor A", itens: [{ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 3 }] };
    await f.db.transaction(async (tx) => registrarCompra(input, tx));
    await assert.rejects(() => f.db.transaction(async (tx) => registrarCompra({ ...input, observacao: "Fornecedor B" }, tx)), (error: unknown) => error instanceof Error && error.message.includes("IDEMPOTENCY_CONFLICT"));
    assert.equal((await f.db.select().from(compraEstoque)).length, 1);
    assert.equal((await f.db.select().from(compraEstoqueItem)).length, 1);
    assert.equal((await f.db.select().from(movimentoEstoque)).length, 1);
  } finally { await f.close(); }
});

test("fingerprint normaliza observação e ordem dos itens no replay", async () => {
  const f = await fixture();
  try {
    const [cerveja] = await f.db.insert(produto).values({ nome: "Cerveja", preco: 8, tipoEstoque: "unidade" }).returning();
    const [unidade] = await f.db.insert(produtoApresentacao).values({ produtoId: cerveja.id, nome: "Unidade", unidade: "unidade", tipoSaldo: "unidades_fechadas", fatorBase: 1 }).returning();
    const itens = [{ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 2 }, { produtoId: cerveja.id, apresentacaoId: unidade.id, quantidade: 5 }];
    const input = { idempotencyKey: "compra-canonica", data: "2026-10-02", custoTotalCentavos: 50000, observacao: " Fornecedor ", itens };
    const primeira = await f.db.transaction(async (tx) => registrarCompra(input, tx));
    const segunda = await f.db.transaction(async (tx) => registrarCompra({ ...input, observacao: "Fornecedor", itens: [...itens].reverse() }, tx));
    assert.equal(segunda.id, primeira.id);
    assert.equal((await f.db.select().from(compraEstoque)).length, 1);
    assert.equal((await f.db.select().from(movimentoEstoque)).length, 2);
  } finally { await f.close(); }
});

test("banco protege unicidade da chave de compra", async () => {
  const f = await fixture();
  try {
    const compra = { idempotencyKey: "compra-unica", data: "2026-10-02", custoTotalCentavos: 100 };
    await f.db.insert(compraEstoque).values(compra);
    await assert.rejects(() => f.db.insert(compraEstoque).values(compra), /Failed query|unique|duplicate/i);
  } finally { await f.close(); }
});

test("compra recusa dia inexistente sem gravar cabeçalho", async () => {
  const f = await fixture();
  try {
    await assert.rejects(() => f.db.transaction(async (tx) => registrarCompra({ idempotencyKey: "compra-data-ruim", data: "2026-02-30", custoTotalCentavos: 100, itens: [{ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 1 }] }, tx)), /data/i);
    assert.equal((await f.db.select().from(compraEstoque)).length, 0);
  } finally { await f.close(); }
});
