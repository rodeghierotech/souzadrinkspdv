import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

// ─── Better Auth Tables ─────────────────────────────────────────────────────

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp" }),
  refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp" }),
  scope: text("scope"),
  password: text("password"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
});

// ─── PDV Tables ──────────────────────────────────────────────────────────────

export const categorias = [
  "cerveja",
  "copao",
  "combo",
  "bebida",
  "outro",
] as const;

export type Categoria = (typeof categorias)[number];

export const produto = sqliteTable("produto", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nome: text("nome").notNull(),
  preco: real("preco").notNull(),
  codigoBarras: text("codigo_barras").unique(),
  categoria: text("categoria", { enum: categorias }).notNull().default("outro"),
  ativo: integer("ativo", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (table) => ({
  idx_barcode: index("idx_produto_barcode").on(table.codigoBarras),
  idx_ativo: index("idx_produto_ativo").on(table.ativo),
}));

export const statusComanda = ["aberta", "fechada", "cancelada"] as const;
export type StatusComanda = (typeof statusComanda)[number];

export const comanda = sqliteTable("comanda", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  identificador: text("identificador").notNull(),
  status: text("status", { enum: statusComanda }).notNull().default("aberta"),
  total: real("total").notNull().default(0),
  observacao: text("observacao"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  fechadaAt: integer("fechada_at", { mode: "timestamp" }),
}, (table) => ({
  idx_status: index("idx_comanda_status").on(table.status),
  idx_created: index("idx_comanda_created").on(table.createdAt),
}));

export const comandaItem = sqliteTable("comanda_item", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  comandaId: integer("comanda_id")
    .notNull()
    .references(() => comanda.id, { onDelete: "cascade" }),
  produtoId: integer("produto_id")
    .notNull()
    .references(() => produto.id),
  quantidade: integer("quantidade").notNull().default(1),
  precoUnitario: real("preco_unitario").notNull(),
  subtotal: real("subtotal").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

// ─── Venda Rápida (sem comanda) ───────────────────────────────────────────────

export const formasPagamento = ["dinheiro", "cartao", "pix"] as const;
export type FormaPagamento = (typeof formasPagamento)[number];

export const venda = sqliteTable("venda", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Subtotal bruto (soma dos itens, sem desconto)
  total: real("total").notNull(),
  // Desconto — apenas UM dos dois é preenchido por venda
  descontoValor: real("desconto_valor"),        // desconto fixo em R$
  descontoPercentual: real("desconto_percentual"), // desconto em %
  // Total que o cliente efetivamente paga
  totalFinal: real("total_final").notNull(),
  formaPagamento: text("forma_pagamento", { enum: formasPagamento }).notNull(),
  valorRecebido: real("valor_recebido"),   // preenchido apenas quando dinheiro
  troco: real("troco"),                    // preenchido apenas quando dinheiro
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (table) => ({
  idx_created: index("idx_venda_created").on(table.createdAt),
}));

export const vendaItem = sqliteTable("venda_item", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  vendaId: integer("venda_id")
    .notNull()
    .references(() => venda.id, { onDelete: "cascade" }),
  produtoId: integer("produto_id")
    .notNull()
    .references(() => produto.id),
  nomeProduto: text("nome_produto").notNull(),   // snapshot do nome no momento da venda
  quantidade: integer("quantidade").notNull().default(1),
  precoUnitario: real("preco_unitario").notNull(),
  subtotal: real("subtotal").notNull(),
});

// ─── Promoções ───────────────────────────────────────────────────────────────

export const tiposPromocao = ["valor", "percentual"] as const;
export type TipoPromocao = (typeof tiposPromocao)[number];

export const promocao = sqliteTable("promocao", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nome: text("nome").notNull(),
  tipo: text("tipo", { enum: tiposPromocao }).notNull(),
  valor: real("valor").notNull(),
  // Datas como strings ISO "YYYY-MM-DD" — mais seguro no SQLite para comparação
  dataInicio: text("data_inicio").notNull(),
  dataFim: text("data_fim").notNull(),
  // Horários opcionais como "HH:MM" (24h)
  horaInicio: text("hora_inicio"),
  horaFim: text("hora_fim"),
  ativo: integer("ativo", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const promocaoProduto = sqliteTable("promocao_produto", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  promocaoId: integer("promocao_id")
    .notNull()
    .references(() => promocao.id, { onDelete: "cascade" }),
  produtoId: integer("produto_id")
    .notNull()
    .references(() => produto.id, { onDelete: "cascade" }),
});

// ─── Types ───────────────────────────────────────────────────────────────────

export type Produto = typeof produto.$inferSelect;
export type NovoProduto = typeof produto.$inferInsert;
export type Comanda = typeof comanda.$inferSelect;
export type NovaComanda = typeof comanda.$inferInsert;
export type ComandaItem = typeof comandaItem.$inferSelect;
export type NovoComandaItem = typeof comandaItem.$inferInsert;
export type Venda = typeof venda.$inferSelect;
export type NovaVenda = typeof venda.$inferInsert;
export type VendaItem = typeof vendaItem.$inferSelect;
export type NovoVendaItem = typeof vendaItem.$inferInsert;
export type Promocao = typeof promocao.$inferSelect;
export type NovaPromocao = typeof promocao.$inferInsert;
export type PromocaoProduto = typeof promocaoProduto.$inferSelect;
