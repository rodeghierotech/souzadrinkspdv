import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createTestDb } from "../../test/create-test-db";
import { compraEstoque, compraEstoqueItem, movimentoEstoque, produto, produtoApresentacao } from "../../db/schema";
import { obterSaldos, registrarAjuste, registrarEntrada, registrarMovimentos, registrarTransferenciaParaAberto } from "./inventory-service";
import { registrarCompra } from "./purchase-service";
import { converterApresentacao, planejarConsumoEstoque } from "../domain/inventory";

function fixture() {
  const context = createTestDb();
  const [whisky] = context.db.insert(produto).values({ nome: "Whisky", preco: 120, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000 }).returning().all();
  const [dose] = context.db.insert(produtoApresentacao).values({ produtoId: whisky.id, nome: "Dose 50 ml", unidade: "dose", tipoSaldo: "volume_aberto_ml", fatorBase: 50 }).returning().all();
  const [garrafa] = context.db.insert(produtoApresentacao).values({ produtoId: whisky.id, nome: "Garrafa", unidade: "unidade", tipoSaldo: "unidades_fechadas", fatorBase: 1 }).returning().all();
  return { ...context, whisky, dose, garrafa };
}

test("saldo começa zerado e a abertura transfere uma garrafa para volume aberto", async () => {
  const f = fixture();
  try {
    assert.deepEqual((await obterSaldos([f.whisky.id], f.db))[f.whisky.id], { unidadesFechadas: 0, volumeAbertoMl: 0 });
    f.db.transaction((tx) => {
      registrarEntrada({ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 5, tipo: "saldo_inicial" }, tx);
    });
    assert.deepEqual((await obterSaldos([f.whisky.id], f.db))[f.whisky.id], { unidadesFechadas: 5, volumeAbertoMl: 0 });
    f.db.transaction((tx) => {
      registrarTransferenciaParaAberto(f.whisky.id, 1, tx);
    });
    assert.deepEqual((await obterSaldos([f.whisky.id], f.db))[f.whisky.id], { unidadesFechadas: 4, volumeAbertoMl: 1000 });
    assert.equal(f.db.select().from(movimentoEstoque).all().length, 3);
  } finally { f.close(); }
});

test("uma venda de caixa com doze unidades consome doze de treze", async () => {
  const f = fixture();
  try {
    const [cerveja] = f.db.insert(produto).values({ nome: "Cerveja", preco: 8, tipoEstoque: "unidade" }).returning().all();
    const [caixa] = f.db.insert(produtoApresentacao).values({ produtoId: cerveja.id, nome: "Caixa 12", unidade: "caixa", tipoSaldo: "unidades_fechadas", fatorBase: 12 }).returning().all();
    const [unidade] = f.db.insert(produtoApresentacao).values({ produtoId: cerveja.id, nome: "Unidade", unidade: "unidade", tipoSaldo: "unidades_fechadas", fatorBase: 1 }).returning().all();
    f.db.transaction((tx) => {
      registrarEntrada({ produtoId: cerveja.id, apresentacaoId: unidade.id, quantidade: 13, tipo: "saldo_inicial" }, tx);
      registrarMovimentos([{ produtoId: cerveja.id, tipoSaldo: "unidades_fechadas", quantidadeBase: -converterApresentacao(caixa, 1), tipoMovimento: "venda" }], tx);
    });
    assert.deepEqual((await obterSaldos([cerveja.id], f.db))[cerveja.id], { unidadesFechadas: 1, volumeAbertoMl: 0 });
  } finally { f.close(); }
});

test("plano com confirmação pendente não é persistido", () => {
  const f = fixture();
  try {
    const plano = planejarConsumoEstoque({ produtoId: f.whisky.id, modo: "volume", unidadesFechadas: 1, volumeAbertoMl: 0, consumoMl: 50, embalagemMl: 1000, confirmarAbertura: false, permitirNegativo: false, tipoMovimentoConsumo: "venda" });
    assert.throws(() => f.db.transaction((tx) => registrarMovimentos(plano, tx)), /confirmações/i);
    assert.equal(f.db.select().from(movimentoEstoque).all().length, 0);
  } finally { f.close(); }
});

test("ajuste sem motivo é recusado e não grava movimento", async () => {
  const f = fixture();
  try {
    assert.throws(() => f.db.transaction((tx) => registrarAjuste({ produtoId: f.whisky.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 2, motivo: "  " }, tx)), /motivo/i);
    assert.equal(f.db.select().from(movimentoEstoque).all().length, 0);
  } finally { f.close(); }
});

test("compra registra itens, custo mensal e movimento vinculado; saldo inicial não cria compra", async () => {
  const f = fixture();
  try {
    f.db.transaction((tx) => {
      registrarEntrada({ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 2, tipo: "saldo_inicial" }, tx);
      registrarCompra({ idempotencyKey: "compra-1", data: "2026-10-02", custoTotalCentavos: 45000, observacao: "Fornecedor", itens: [{ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 3 }] }, tx);
    });
    const compras = f.db.select().from(compraEstoque).all();
    const itens = f.db.select().from(compraEstoqueItem).all();
    const movimentos = f.db.select().from(movimentoEstoque).where(eq(movimentoEstoque.tipoMovimento, "compra")).all();
    assert.equal(compras.length, 1);
    assert.equal(compras[0].custoTotalCentavos, 45000);
    assert.equal(itens.length, 1);
    assert.equal(itens[0].quantidadeBase, 3);
    assert.equal(movimentos.length, 1);
    assert.equal(movimentos[0].origemTipo, "compra_estoque");
    assert.equal(movimentos[0].origemId, compras[0].id);
    assert.deepEqual((await obterSaldos([f.whisky.id], f.db))[f.whisky.id], { unidadesFechadas: 5, volumeAbertoMl: 0 });
  } finally { f.close(); }
});

test("lote de movimentos que estoura saldo agregado é rejeitado integralmente", () => {
  const f = fixture();
  try {
    f.db.transaction((tx) => registrarMovimentos([{ produtoId: f.whisky.id, tipoSaldo: "unidades_fechadas", quantidadeBase: Number.MAX_SAFE_INTEGER - 1, tipoMovimento: "saldo_inicial" }], tx));
    assert.throws(() => f.db.transaction((tx) => registrarMovimentos([
      { produtoId: f.whisky.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 1, tipoMovimento: "ajuste" },
      { produtoId: f.whisky.id, tipoSaldo: "unidades_fechadas", quantidadeBase: 1, tipoMovimento: "ajuste" },
    ], tx)), /inteiro seguro|limite/i);
    assert.equal(f.db.select().from(movimentoEstoque).all().length, 1);
  } finally { f.close(); }
});

test("repetir a compra com a mesma chave retorna a compra sem duplicar estoque", () => {
  const f = fixture();
  try {
    const input = { idempotencyKey: "compra-retry-1", data: "2026-10-02", custoTotalCentavos: 45000, itens: [{ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 3 }] };
    const primeira = f.db.transaction((tx) => registrarCompra(input, tx));
    const segunda = f.db.transaction((tx) => registrarCompra(input, tx));
    assert.equal(segunda.id, primeira.id);
    assert.equal(segunda.requestFingerprint, primeira.requestFingerprint);
    assert.ok(primeira.requestFingerprint);
    assert.equal(f.db.select().from(compraEstoque).all().length, 1);
    assert.equal(f.db.select().from(compraEstoqueItem).all().length, 1);
    assert.equal(f.db.select().from(movimentoEstoque).all().length, 1);
    assert.equal(obterSaldos([f.whisky.id], f.db)[f.whisky.id].unidadesFechadas, 3);
  } finally { f.close(); }
});

test("chave existente não encobre data, custo ou item inválido", () => {
  const f = fixture();
  try {
    const input = { idempotencyKey: "compra-validada", data: "2026-10-02", custoTotalCentavos: 45000, itens: [{ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 3 }] };
    f.db.transaction((tx) => registrarCompra(input, tx));
    assert.throws(() => f.db.transaction((tx) => registrarCompra({ ...input, data: "2026-02-30" }, tx)), /data/i);
    assert.throws(() => f.db.transaction((tx) => registrarCompra({ ...input, custoTotalCentavos: 0 }, tx)), /custo/i);
    assert.throws(() => f.db.transaction((tx) => registrarCompra({ ...input, itens: [{ ...input.itens[0], quantidade: 0 }] }, tx)), /quantidade|item/i);
    assert.equal(f.db.select().from(compraEstoque).all().length, 1);
  } finally { f.close(); }
});

test("mesma chave com payload diferente gera conflito e não altera a compra", () => {
  const f = fixture();
  try {
    const input = { idempotencyKey: "compra-conflito", data: "2026-10-02", custoTotalCentavos: 45000, observacao: "Fornecedor A", itens: [{ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 3 }] };
    f.db.transaction((tx) => registrarCompra(input, tx));
    assert.throws(() => f.db.transaction((tx) => registrarCompra({ ...input, observacao: "Fornecedor B" }, tx)), (error: unknown) => error instanceof Error && error.message.includes("IDEMPOTENCY_CONFLICT"));
    assert.equal(f.db.select().from(compraEstoque).all().length, 1);
    assert.equal(f.db.select().from(compraEstoqueItem).all().length, 1);
    assert.equal(f.db.select().from(movimentoEstoque).all().length, 1);
  } finally { f.close(); }
});

test("fingerprint normaliza observação e ordem dos itens no replay", () => {
  const f = fixture();
  try {
    const [cerveja] = f.db.insert(produto).values({ nome: "Cerveja", preco: 8, tipoEstoque: "unidade" }).returning().all();
    const [unidade] = f.db.insert(produtoApresentacao).values({ produtoId: cerveja.id, nome: "Unidade", unidade: "unidade", tipoSaldo: "unidades_fechadas", fatorBase: 1 }).returning().all();
    const itens = [{ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 2 }, { produtoId: cerveja.id, apresentacaoId: unidade.id, quantidade: 5 }];
    const input = { idempotencyKey: "compra-canonica", data: "2026-10-02", custoTotalCentavos: 50000, observacao: " Fornecedor ", itens };
    const primeira = f.db.transaction((tx) => registrarCompra(input, tx));
    const segunda = f.db.transaction((tx) => registrarCompra({ ...input, observacao: "Fornecedor", itens: [...itens].reverse() }, tx));
    assert.equal(segunda.id, primeira.id);
    assert.equal(f.db.select().from(compraEstoque).all().length, 1);
    assert.equal(f.db.select().from(movimentoEstoque).all().length, 2);
  } finally { f.close(); }
});

test("banco protege unicidade da chave de compra", () => {
  const f = fixture();
  try {
    const compra = { idempotencyKey: "compra-unica", data: "2026-10-02", custoTotalCentavos: 100 };
    f.db.insert(compraEstoque).values(compra).run();
    assert.throws(() => f.db.insert(compraEstoque).values(compra).run(), /unique|constraint/i);
  } finally { f.close(); }
});

test("compra recusa dia inexistente sem gravar cabeçalho", () => {
  const f = fixture();
  try {
    assert.throws(() => f.db.transaction((tx) => registrarCompra({ idempotencyKey: "compra-data-ruim", data: "2026-02-30", custoTotalCentavos: 100, itens: [{ produtoId: f.whisky.id, apresentacaoId: f.garrafa.id, quantidade: 1 }] }, tx)), /data/i);
    assert.equal(f.db.select().from(compraEstoque).all().length, 0);
  } finally { f.close(); }
});

// Contrato de compilação: compra exige a transação aberta pela rota.
if (false) {
  const f = fixture();
  // @ts-expect-error DB genérico não atende o contrato de registrarCompra
  registrarCompra({ idempotencyKey: "tipo", data: "2026-10-02", custoTotalCentavos: 100, itens: [] }, f.db);
}
