import { and, eq } from "drizzle-orm";
import { obterClientePostgres, obterDbPostgres } from "./postgres";
import { produto, produtoApresentacao, type NovoProduto } from "./schema.postgres";
import { metadadosAusentesDoExemplo } from "./seed-catalog";

const produtos: NovoProduto[] = [
  { nome: "Cerveja Heineken 600ml", preco: 12, categoria: "cerveja", codigoBarras: "7896045500073", marca: "Heineken", tipoEstoque: "unidade", conteudoEmbalagemMl: 600 },
  { nome: "Cerveja Brahma 600ml", preco: 8, categoria: "cerveja", codigoBarras: "7891149101018" },
  { nome: "Cerveja Stella Artois 600ml", preco: 14, categoria: "cerveja", codigoBarras: "7896045500288" },
  { nome: "Cerveja Corona 355ml", preco: 10, categoria: "cerveja", codigoBarras: "7501062143014" },
  { nome: "Cerveja Skol 350ml", preco: 5, categoria: "cerveja", codigoBarras: "7891991002476" },
  { nome: "Copão Caipirinha", preco: 18, categoria: "copao", codigoBarras: null, marca: "SOUZA DRINKS & Conveniência", tipoEstoque: "preparado" },
  { nome: "Copão Long Island", preco: 22, categoria: "copao", codigoBarras: null },
  { nome: "Copão Vodka Energético", preco: 20, categoria: "copao", codigoBarras: null },
  { nome: "Combo 2 Heineken + Petisco", preco: 28, categoria: "combo", codigoBarras: null },
  { nome: "Combo 4 Brahmas + Fritas", preco: 35, categoria: "combo", codigoBarras: null },
  { nome: "Vodka Smirnoff 1L", preco: 65, categoria: "bebida", codigoBarras: "7891050500021" },
  { nome: "Whisky Red Label 1L", preco: 110, categoria: "bebida", codigoBarras: "5000267023656", marca: "Johnnie Walker", tipoEstoque: "liquido", conteudoEmbalagemMl: 1000, volumeDoseMl: 50 },
  { nome: "Água Mineral 500ml", preco: 3, categoria: "bebida", codigoBarras: "7896259410023" },
  { nome: "Refrigerante Coca-Cola 350ml", preco: 5, categoria: "bebida", codigoBarras: "7894900011517" },
  { nome: "Energético Red Bull 250ml", preco: 12, categoria: "bebida", codigoBarras: "9002490100070" },
];

async function seed() {
  const db = obterDbPostgres();
  await db.transaction(async (tx) => {
    const cadastrados = new Map<string, typeof produto.$inferSelect>();
    for (const cadastro of produtos) {
      const [existente] = cadastro.codigoBarras
        ? await tx.select().from(produto).where(eq(produto.codigoBarras, cadastro.codigoBarras)).limit(1)
        : await tx.select().from(produto).where(eq(produto.nome, cadastro.nome)).limit(1);
      const metadados = existente ? metadadosAusentesDoExemplo(existente, cadastro) : {};
      if (existente && Object.keys(metadados).length) await tx.update(produto).set(metadados).where(eq(produto.id, existente.id));
      const [salvo] = existente ? [{ ...existente, ...metadados }] : await tx.insert(produto).values(cadastro).returning();
      cadastrados.set(cadastro.nome, salvo);
    }
    const heineken = cadastrados.get("Cerveja Heineken 600ml");
    const whisky = cadastrados.get("Whisky Red Label 1L");
    const apresentacoes: Array<typeof produtoApresentacao.$inferInsert> = [];
    if (heineken?.tipoEstoque === "unidade") apresentacoes.push({ produtoId: heineken.id, nome: "Garrafa 600 ml", unidade: "unidade", tipoSaldo: "unidades_fechadas", fatorBase: 1, precoCentavos: 1200 }, { produtoId: heineken.id, nome: "Caixa com 12", unidade: "caixa", tipoSaldo: "unidades_fechadas", fatorBase: 12, precoCentavos: 13200 });
    if (whisky?.tipoEstoque === "liquido") apresentacoes.push({ produtoId: whisky.id, nome: "Garrafa 1 L", unidade: "litro", tipoSaldo: "volume_aberto_ml", fatorBase: 1000, precoCentavos: 11000 }, { produtoId: whisky.id, nome: "Dose 50 ml", unidade: "dose", tipoSaldo: "volume_aberto_ml", fatorBase: 50, precoCentavos: 1600 });
    for (const apresentacao of apresentacoes) {
      const [existente] = await tx.select().from(produtoApresentacao).where(and(eq(produtoApresentacao.produtoId, apresentacao.produtoId), eq(produtoApresentacao.nome, apresentacao.nome))).limit(1);
      if (!existente) await tx.insert(produtoApresentacao).values(apresentacao);
    }
  });
  console.log("Catálogo base PostgreSQL conferido de forma aditiva; estoque existente não foi alterado.");
}

seed().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => { await obterClientePostgres().end({ timeout: 0 }); });
