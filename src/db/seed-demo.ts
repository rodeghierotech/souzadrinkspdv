import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";
import {
  comanda,
  comandaItem,
  produto,
  promocao,
  promocaoProduto,
  venda,
  vendaItem,
} from "./schema";

const DEMO_DB = process.env.DEMO_DATABASE_URL || "./santa-adega-demo.db";
const DB_PATH = path.resolve(process.cwd(), DEMO_DB);

process.env.DATABASE_URL = DEMO_DB;
process.env.BETTER_AUTH_SECRET =
  process.env.BETTER_AUTH_SECRET || "demo-local-secret-change-me-please-32-chars";
process.env.BETTER_AUTH_URL = process.env.BETTER_AUTH_URL || "http://localhost:3000";
process.env.DEMO_DISABLE_SIGNUP = "false";

for (const suffix of ["", "-wal", "-shm"]) {
  const file = `${DB_PATH}${suffix}`;
  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
  }
}

const sqlite = new Database(DB_PATH);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

const db = drizzle({ client: sqlite, schema });

const produtos = [
  { nome: "Cerveja Pilsen 600ml", preco: 9.9, categoria: "cerveja" as const, codigoBarras: "7890000000011" },
  { nome: "Cerveja Premium 600ml", preco: 13.5, categoria: "cerveja" as const, codigoBarras: "7890000000028" },
  { nome: "Cerveja Long Neck 330ml", preco: 8.0, categoria: "cerveja" as const, codigoBarras: "7890000000035" },
  { nome: "Copao Tropical", preco: 18.0, categoria: "copao" as const, codigoBarras: null },
  { nome: "Copao Vodka Energetico", preco: 22.0, categoria: "copao" as const, codigoBarras: null },
  { nome: "Copao Gin Citrus", preco: 24.0, categoria: "copao" as const, codigoBarras: null },
  { nome: "Combo Balcao 4 Cervejas", preco: 36.0, categoria: "combo" as const, codigoBarras: null },
  { nome: "Combo Casal", preco: 54.0, categoria: "combo" as const, codigoBarras: null },
  { nome: "Agua Mineral 500ml", preco: 4.0, categoria: "bebida" as const, codigoBarras: "7890000000042" },
  { nome: "Refrigerante Lata", preco: 6.0, categoria: "bebida" as const, codigoBarras: "7890000000059" },
  { nome: "Energetico 269ml", preco: 12.0, categoria: "bebida" as const, codigoBarras: "7890000000066" },
  { nome: "Dose Whisky", preco: 16.0, categoria: "bebida" as const, codigoBarras: null },
  { nome: "Petisco Batata", preco: 19.0, categoria: "outro" as const, codigoBarras: null },
  { nome: "Porcao Mini Salgados", preco: 28.0, categoria: "outro" as const, codigoBarras: null },
];

async function seedDemo() {
  console.log("Preparando banco demo...");
  migrate(db, { migrationsFolder: "./src/db/migrations" });

  const insertedProducts = await db.insert(produto).values(produtos).returning();

  const happyHour = await db
    .insert(promocao)
    .values({
      nome: "Happy hour demo",
      tipo: "percentual",
      valor: 10,
      dataInicio: "2026-01-01",
      dataFim: "2026-12-31",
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
      status: "aberta",
      total: 47.5,
      observacao: "Cliente demonstracao",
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
      total: 64,
      descontoValor: 4,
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

  const { auth } = await import("../lib/auth");
  await auth.api.signUpEmail({
    body: {
      name: "Usuario Demo",
      email: "demo@santaadega.local",
      password: "Demo@123456",
    },
  });

  console.log("Demo pronta em " + DB_PATH);
  console.log("Login: demo@santaadega.local / Demo@123456");
}

seedDemo()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => sqlite.close());
