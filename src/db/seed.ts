import Database from "better-sqlite3";
import path from "path";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import { produto, produtoApresentacao, type NovoProduto } from "./schema";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { eq } from "drizzle-orm";
import { metadadosAusentesDoExemplo } from "./seed-catalog";

const DB_PATH = path.resolve(process.cwd(), process.env.DATABASE_URL || "./santa-adega.db");
const sqlite = new Database(DB_PATH);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

const db = drizzle({ client: sqlite, schema });

migrate(db, { migrationsFolder: "./src/db/migrations" });

async function seed() {
  console.log("🌱 Iniciando seed do banco de dados...");

  const produtos: NovoProduto[] = [
    { nome: "Cerveja Heineken 600ml", preco: 12.0, categoria: "cerveja" as const, codigoBarras: "7896045500073", marca: "Heineken", tipoEstoque: "unidade" as const, conteudoEmbalagemMl: 600 },
    { nome: "Cerveja Brahma 600ml", preco: 8.0, categoria: "cerveja" as const, codigoBarras: "7891149101018" },
    { nome: "Cerveja Stella Artois 600ml", preco: 14.0, categoria: "cerveja" as const, codigoBarras: "7896045500288" },
    { nome: "Cerveja Corona 355ml", preco: 10.0, categoria: "cerveja" as const, codigoBarras: "7501062143014" },
    { nome: "Cerveja Skol 350ml", preco: 5.0, categoria: "cerveja" as const, codigoBarras: "7891991002476" },
    { nome: "Copão Caipirinha", preco: 18.0, categoria: "copao" as const, codigoBarras: null, marca: "Santa Adega", tipoEstoque: "preparado" as const },
    { nome: "Copão Long Island", preco: 22.0, categoria: "copao" as const, codigoBarras: null },
    { nome: "Copão Vodka Energético", preco: 20.0, categoria: "copao" as const, codigoBarras: null },
    { nome: "Combo 2 Heineken + Petisco", preco: 28.0, categoria: "combo" as const, codigoBarras: null },
    { nome: "Combo 4 Brahmas + Fritas", preco: 35.0, categoria: "combo" as const, codigoBarras: null },
    { nome: "Vodka Smirnoff 1L", preco: 65.0, categoria: "bebida" as const, codigoBarras: "7891050500021" },
    { nome: "Whisky Red Label 1L", preco: 110.0, categoria: "bebida" as const, codigoBarras: "5000267023656", marca: "Johnnie Walker", tipoEstoque: "liquido" as const, conteudoEmbalagemMl: 1000, volumeDoseMl: 50 },
    { nome: "Água Mineral 500ml", preco: 3.0, categoria: "bebida" as const, codigoBarras: "7896259410023" },
    { nome: "Refrigerante Coca-Cola 350ml", preco: 5.0, categoria: "bebida" as const, codigoBarras: "7894900011517" },
    { nome: "Energético Red Bull 250ml", preco: 12.0, categoria: "bebida" as const, codigoBarras: "9002490100070" },
  ];

  const cadastrados = new Map<string, typeof produto.$inferSelect>();
  for (const p of produtos) {
    const existente = p.codigoBarras
      ? db.select().from(produto).where(eq(produto.codigoBarras, p.codigoBarras)).get()
      : db.select().from(produto).where(eq(produto.nome, p.nome)).get();
    const metadados = existente ? metadadosAusentesDoExemplo(existente, p) : {};
    if (existente && Object.keys(metadados).length > 0) db.update(produto).set(metadados).where(eq(produto.id, existente.id)).run();
    const cadastro = existente ? { ...existente, ...metadados } : db.insert(produto).values(p).returning().get();
    cadastrados.set(p.nome, cadastro);
  }

  const heineken = cadastrados.get("Cerveja Heineken 600ml");
  const whisky = cadastrados.get("Whisky Red Label 1L");
  const apresentacoes: Array<typeof produtoApresentacao.$inferInsert> = [];
  if (heineken?.tipoEstoque === "unidade") apresentacoes.push(
    { produtoId: heineken.id, nome: "Garrafa 600 ml", unidade: "unidade", tipoSaldo: "unidades_fechadas", fatorBase: 1, precoCentavos: 1200 },
    { produtoId: heineken.id, nome: "Caixa com 12", unidade: "caixa", tipoSaldo: "unidades_fechadas", fatorBase: 12, precoCentavos: 13200 },
  );
  if (whisky?.tipoEstoque === "liquido") apresentacoes.push(
    { produtoId: whisky.id, nome: "Garrafa 1 L", unidade: "litro", tipoSaldo: "unidades_fechadas", fatorBase: 1, precoCentavos: 11000 },
    { produtoId: whisky.id, nome: "Dose 50 ml", unidade: "dose", tipoSaldo: "volume_aberto_ml", fatorBase: 50, precoCentavos: 1600 },
  );
  for (const apresentacao of apresentacoes) {
    const existente = db.select().from(produtoApresentacao).where(eq(produtoApresentacao.produtoId, apresentacao.produtoId)).all().find((item) => item.nome === apresentacao.nome);
    if (!existente) db.insert(produtoApresentacao).values(apresentacao).run();
  }

  console.log("✅ Catálogo base conferido de forma aditiva; estoque existente não foi alterado.");
  console.log("\n🚀 Sistema pronto! Acesse /login para criar sua conta admin.");
}

seed().catch(console.error).finally(() => sqlite.close());
