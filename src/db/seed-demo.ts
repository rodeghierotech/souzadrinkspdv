import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { loadEnvConfig } from "@next/env";
import postgres from "postgres";
import * as schema from "./schema.postgres";
import {
  caixaSessao,
  cliente,
  comanda,
  comandaLancamento,
  comandaItem,
  compraEstoque,
  compraEstoqueItem,
  consumo,
  consumoItem,
  despesa,
  fichaTecnicaItem,
  movimentoEstoque,
  produto,
  produtoApresentacao,
  promocao,
  promocaoProduto,
  rateio,
  recebimento,
  recebimentoParcela,
  venda,
  vendaItem,
} from "./schema.postgres";
import { opcoesClientePostgres } from "./connection-options";
import { obterClientePostgres } from "./postgres";
import { obterUrlBancoDemo } from "./seed-safety";
import { dataOperacional } from "../lib/domain/business-date";

Object.assign(process.env, { NODE_ENV: process.env.NODE_ENV || "test" });
loadEnvConfig(process.cwd(), false);

const DEMO_DATABASE_URL = obterUrlBancoDemo(process.env);

// Better Auth é carregado apenas no fim do seed e precisa usar o mesmo banco
// demonstrativo explícito, nunca a URL de runtime herdada do shell.
process.env.DATABASE_URL = DEMO_DATABASE_URL;
process.env.BETTER_AUTH_SECRET =
  process.env.BETTER_AUTH_SECRET || "demo-local-secret-change-me-please-32-chars";
process.env.BETTER_AUTH_URL = process.env.BETTER_AUTH_URL || "http://localhost:3000";
process.env.DEMO_DISABLE_SIGNUP = "false";

const client = postgres(DEMO_DATABASE_URL, { ...opcoesClientePostgres(DEMO_DATABASE_URL), max: 1 });
const db = drizzle({ client, schema });
let clienteAutenticacaoFoiAberto = false;

const produtos = [
  { nome: "Cerveja Pilsen 600ml", preco: 9.9, categoria: "cerveja" as const, codigoBarras: "7890000000011", marca: "Adega Demo", tipoEstoque: "unidade" as const, conteudoEmbalagemMl: 600 },
  { nome: "Cerveja Premium 600ml", preco: 13.5, categoria: "cerveja" as const, codigoBarras: "7890000000028" },
  { nome: "Cerveja Long Neck 330ml", preco: 8.0, categoria: "cerveja" as const, codigoBarras: "7890000000035" },
  { nome: "Copao Tropical", preco: 18.0, categoria: "copao" as const, codigoBarras: null, marca: "SOUZA DRINKS", tipoEstoque: "preparado" as const },
  { nome: "Copao Vodka Energetico", preco: 22.0, categoria: "copao" as const, codigoBarras: null },
  { nome: "Copao Gin Citrus", preco: 24.0, categoria: "copao" as const, codigoBarras: null },
  { nome: "Combo Balcao 4 Cervejas", preco: 36.0, categoria: "combo" as const, codigoBarras: null },
  { nome: "Combo Casal", preco: 54.0, categoria: "combo" as const, codigoBarras: null },
  { nome: "Agua Mineral 500ml", preco: 4.0, categoria: "bebida" as const, codigoBarras: "7890000000042" },
  { nome: "Refrigerante Lata", preco: 6.0, categoria: "bebida" as const, codigoBarras: "7890000000059" },
  { nome: "Energetico 269ml", preco: 12.0, categoria: "bebida" as const, codigoBarras: "7890000000066" },
  { nome: "Whisky Demo 1L", preco: 110.0, categoria: "bebida" as const, codigoBarras: "7890000000073", marca: "Adega Demo", tipoEstoque: "liquido" as const, conteudoEmbalagemMl: 1000, volumeDoseMl: 50 },
  { nome: "Petisco Batata", preco: 19.0, categoria: "outro" as const, codigoBarras: null },
  { nome: "Xarope Tropical 1L", preco: 25.0, categoria: "bebida" as const, codigoBarras: "7890000000080", marca: "Adega Demo", tipoEstoque: "liquido" as const, conteudoEmbalagemMl: 1000, volumeDoseMl: 50 },
];

async function seedDemo() {
  console.log("Preparando banco demo...");
  await migrate(db, { migrationsFolder: "./src/db/migrations-postgres" });

  const tables = await client.unsafe(
    "select tablename from pg_tables where schemaname = 'public' and tablename <> '__drizzle_migrations'",
  ) as { tablename: string }[];
  const identifiers = tables.map(({ tablename }) => `\"${tablename.replaceAll('\"', '\"\"')}\"`);
  if (identifiers.length) {
    await client.unsafe(`truncate table ${identifiers.join(", ")} restart identity cascade`);
  }

  const insertedProducts = await db.insert(produto).values(produtos).returning();

  const apresentacoes = await db.insert(produtoApresentacao).values([
    { produtoId: insertedProducts[0].id, nome: "Garrafa 600 ml", unidade: "unidade", tipoSaldo: "unidades_fechadas", fatorBase: 1, precoCentavos: 990 },
    { produtoId: insertedProducts[0].id, nome: "Caixa com 12", unidade: "caixa", tipoSaldo: "unidades_fechadas", fatorBase: 12, precoCentavos: 10800 },
    { produtoId: insertedProducts[3].id, nome: "Copão 500 ml", unidade: "unidade", tipoSaldo: "unidades_fechadas", fatorBase: 1, precoCentavos: 1800 },
    { produtoId: insertedProducts[11].id, nome: "Garrafa 1 L", unidade: "litro", tipoSaldo: "volume_aberto_ml", fatorBase: 1000, precoCentavos: 11000 },
    { produtoId: insertedProducts[11].id, nome: "Dose 50 ml", unidade: "dose", tipoSaldo: "volume_aberto_ml", fatorBase: 50, precoCentavos: 1600 },
    { produtoId: insertedProducts[13].id, nome: "Garrafa 1 L", unidade: "litro", tipoSaldo: "volume_aberto_ml", fatorBase: 1000, precoCentavos: 2500 },
  ]).returning();

  await db.insert(fichaTecnicaItem).values([
    { produtoPreparadoId: insertedProducts[3].id, ingredienteId: insertedProducts[11].id, quantidadeMl: 50 },
    { produtoPreparadoId: insertedProducts[3].id, ingredienteId: insertedProducts[13].id, quantidadeMl: 150 },
  ]);

  const momentoDemo = new Date();
  const dataDemo = dataOperacional(momentoDemo);
  const minutosDepois = (minutos: number) => new Date(momentoDemo.getTime() + minutos * 60_000);
  await db.insert(movimentoEstoque).values([
    { produtoId: insertedProducts[0].id, tipoSaldo: "unidades_fechadas", quantidadeBase: 13, tipoMovimento: "saldo_inicial", origemTipo: "seed_demo", observacao: "Contagem física inicial demo", createdAt: momentoDemo },
    { produtoId: insertedProducts[11].id, tipoSaldo: "unidades_fechadas", quantidadeBase: 5, tipoMovimento: "saldo_inicial", origemTipo: "seed_demo", observacao: "Cinco garrafas fechadas", createdAt: momentoDemo },
    { produtoId: insertedProducts[13].id, tipoSaldo: "unidades_fechadas", quantidadeBase: 3, tipoMovimento: "saldo_inicial", origemTipo: "seed_demo", observacao: "Três garrafas fechadas", createdAt: momentoDemo },
    { produtoId: insertedProducts[11].id, tipoSaldo: "unidades_fechadas", quantidadeBase: -1, tipoMovimento: "abertura_embalagem", origemTipo: "seed_demo", observacao: "Abertura confirmada para doses", createdAt: momentoDemo },
    { produtoId: insertedProducts[11].id, tipoSaldo: "volume_aberto_ml", quantidadeBase: 1000, tipoMovimento: "abertura_embalagem", origemTipo: "seed_demo", observacao: "Volume aberto da garrafa", createdAt: momentoDemo },
  ]);

  const compraDemo = await db.insert(compraEstoque).values({ idempotencyKey: "demo-compra-001", requestFingerprint: "demo-compra-001", data: dataDemo, custoTotalCentavos: 9000, observacao: "Caixa de cerveja para demonstração", createdAt: momentoDemo }).returning();
  await db.insert(compraEstoqueItem).values({ compraId: compraDemo[0].id, produtoId: insertedProducts[0].id, apresentacaoId: apresentacoes[1].id, quantidade: 1, quantidadeBase: 12 });
  await db.insert(movimentoEstoque).values({ produtoId: insertedProducts[0].id, tipoSaldo: "unidades_fechadas", quantidadeBase: 12, tipoMovimento: "compra", origemTipo: "compra_estoque", origemId: compraDemo[0].id, observacao: "Uma caixa com 12", createdAt: momentoDemo });

  const happyHour = await db
    .insert(promocao)
    .values({
      nome: "Happy hour demo",
      tipo: "percentual",
      valor: 10,
      dataInicio: "2020-01-01",
      dataFim: "2099-12-31",
      horaInicio: "18:00",
      horaFim: "21:00",
      ativo: true,
    })
    .returning();

  await db.insert(promocaoProduto).values(
    insertedProducts.slice(0, 3).map((p) => ({
      promocaoId: happyHour[0].id,
      produtoId: p.id,
    }))
  );

  const mesa12 = await db
    .insert(comanda)
    .values({
      identificador: "Mesa 12",
      status: "fechada",
      total: 49,
      observacao: "Comanda legada demonstrativa",
      fechadaAt: momentoDemo,
    })
    .returning();

  await db.insert(comandaItem).values([
    {
      comandaId: mesa12[0].id,
      produtoId: insertedProducts[1].id,
      quantidade: 2,
      precoUnitario: 13.5,
      subtotal: 27,
    },
    {
      comandaId: mesa12[0].id,
      produtoId: insertedProducts[4].id,
      quantidade: 1,
      precoUnitario: 22,
      subtotal: 22,
    },
  ]);

  const vendaRapida = await db
    .insert(venda)
    .values({
      total: 60,
      totalFinal: 60,
      formaPagamento: "pix",
    })
    .returning();

  await db.insert(vendaItem).values([
    {
      vendaId: vendaRapida[0].id,
      produtoId: insertedProducts[6].id,
      nomeProduto: insertedProducts[6].nome,
      quantidade: 1,
      precoUnitario: insertedProducts[6].preco,
      subtotal: insertedProducts[6].preco,
    },
    {
      vendaId: vendaRapida[0].id,
      produtoId: insertedProducts[10].id,
      nomeProduto: insertedProducts[10].nome,
      quantidade: 2,
      precoUnitario: insertedProducts[10].preco,
      subtotal: insertedProducts[10].preco * 2,
    },
  ]);

  const caixaDemo = await db.insert(caixaSessao).values({
    dataOperacional: dataDemo,
    status: "aberto",
    fundoInicialCentavos: 10000,
    totalDinheiroCentavos: 1200,
    totalPixCentavos: 1390,
    totalCartaoCentavos: 2000,
    abertaAt: momentoDemo,
  }).returning();

  const pessoas = await db.insert(cliente).values([
    { nome: "Bruno Demo", telefone: null, createdAt: minutosDepois(5), updatedAt: minutosDepois(5) },
  ]).returning();
  const comandaBruno = await db.insert(comanda).values({ clienteId: pessoas[0].id, identificador: "Bruno Demo", status: "aberta", total: 5.9, observacao: "Parte pendente do litrão compartilhado", createdAt: minutosDepois(10) }).returning();

  const consumoDividido = await db.insert(consumo).values({
    caixaId: caixaDemo[0].id,
    idempotencyKey: "demo-consumo-split-001",
    requestFingerprint: "demo-consumo-split-001",
    status: "concluido",
    totalBrutoCentavos: 1980,
    descontoCentavos: 0,
    totalFinalCentavos: 1980,
    createdAt: minutosDepois(10),
  }).returning();
  const itemDividido = await db.insert(consumoItem).values({ consumoId: consumoDividido[0].id, produtoId: insertedProducts[0].id, apresentacaoId: apresentacoes[0].id, nomeProduto: insertedProducts[0].nome, quantidade: 2, precoUnitarioCentavos: 990, subtotalCentavos: 1980, createdAt: minutosDepois(10) }).returning();
  const debitoBruno = await db.insert(comandaLancamento).values({ comandaId: comandaBruno[0].id, tipo: "debito", valorCentavos: 990, descricao: "1 parte de cerveja compartilhada", origemTipo: "consumo", origemId: consumoDividido[0].id, createdAt: minutosDepois(10) }).returning();
  await db.insert(rateio).values([
    { consumoItemId: itemDividido[0].id, destino: "pagamento_imediato", valorCentavos: 990, createdAt: minutosDepois(10) },
    { consumoItemId: itemDividido[0].id, destino: "comanda", valorCentavos: 990, comandaId: comandaBruno[0].id, comandaLancamentoId: debitoBruno[0].id, createdAt: minutosDepois(10) },
  ]);
  const recebimentoSplit = await db.insert(recebimento).values({ caixaId: caixaDemo[0].id, consumoId: consumoDividido[0].id, idempotencyKey: "demo-recebimento-split-001", totalCentavos: 990, status: "confirmado", createdAt: minutosDepois(10) }).returning();
  await db.insert(recebimentoParcela).values({ recebimentoId: recebimentoSplit[0].id, formaPagamento: "pix", valorCentavos: 990 });
  await db.insert(movimentoEstoque).values({ produtoId: insertedProducts[0].id, tipoSaldo: "unidades_fechadas", quantidadeBase: -2, tipoMovimento: "venda", origemTipo: "consumo", origemId: consumoDividido[0].id, observacao: "Litrão compartilhado", createdAt: minutosDepois(10) });

  const recebimentoParcial = await db.insert(recebimento).values({ caixaId: caixaDemo[0].id, comandaId: comandaBruno[0].id, idempotencyKey: "demo-recebimento-parcial-001", totalCentavos: 400, status: "confirmado", createdAt: minutosDepois(20) }).returning();
  await db.insert(recebimentoParcela).values({ recebimentoId: recebimentoParcial[0].id, formaPagamento: "pix", valorCentavos: 400 });
  await db.insert(comandaLancamento).values({ comandaId: comandaBruno[0].id, tipo: "credito", valorCentavos: 400, descricao: "Pagamento parcial", origemTipo: "recebimento", origemId: recebimentoParcial[0].id, createdAt: minutosDepois(20) });

  const consumoMisto = await db.insert(consumo).values({ caixaId: caixaDemo[0].id, idempotencyKey: "demo-consumo-misto-001", requestFingerprint: "demo-consumo-misto-001", status: "concluido", totalBrutoCentavos: 3200, descontoCentavos: 0, totalFinalCentavos: 3200, createdAt: minutosDepois(30) }).returning();
  const itemMisto = await db.insert(consumoItem).values({ consumoId: consumoMisto[0].id, produtoId: insertedProducts[11].id, apresentacaoId: apresentacoes[4].id, nomeProduto: "Dose Whisky", quantidade: 2, precoUnitarioCentavos: 1600, subtotalCentavos: 3200, createdAt: minutosDepois(30) }).returning();
  await db.insert(rateio).values({ consumoItemId: itemMisto[0].id, destino: "pagamento_imediato", valorCentavos: 3200, createdAt: minutosDepois(30) });
  const pagamentoMisto = await db.insert(recebimento).values({ caixaId: caixaDemo[0].id, consumoId: consumoMisto[0].id, idempotencyKey: "demo-recebimento-misto-001", totalCentavos: 3200, valorRecebidoDinheiroCentavos: 1500, trocoCentavos: 300, status: "confirmado", createdAt: minutosDepois(30) }).returning();
  await db.insert(recebimentoParcela).values([
    { recebimentoId: pagamentoMisto[0].id, formaPagamento: "dinheiro", valorCentavos: 1200 },
    { recebimentoId: pagamentoMisto[0].id, formaPagamento: "cartao", valorCentavos: 2000 },
  ]);
  await db.insert(movimentoEstoque).values({ produtoId: insertedProducts[11].id, tipoSaldo: "volume_aberto_ml", quantidadeBase: -100, tipoMovimento: "venda", origemTipo: "consumo", origemId: consumoMisto[0].id, observacao: "Duas doses", createdAt: minutosDepois(30) });

  await db.insert(despesa).values({ descricao: "Gelo e descartáveis", categoria: "operacional", valorCentavos: 2500, data: dataDemo, createdAt: minutosDepois(40) });

  const { auth } = await import("../lib/auth");
  clienteAutenticacaoFoiAberto = true;
  await auth.api.signUpEmail({
    body: {
      name: "Usuario Demo",
      email: "demo@souzadrinks.local",
      password: "Demo@123456",
    },
  });

  console.log("Demo PostgreSQL pronta.");
  console.log("Login: demo@souzadrinks.local / Demo@123456");
}

seedDemo()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end({ timeout: 0 });
    if (clienteAutenticacaoFoiAberto) await obterClientePostgres().end({ timeout: 0 });
  });
