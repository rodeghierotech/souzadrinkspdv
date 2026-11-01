import { pgTable, text, integer, serial, bigint, doublePrecision, boolean, timestamp, index, uniqueIndex, check, type AnyPgColumn } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// ─── Better Auth Tables ─────────────────────────────────────────────────────

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true, mode: "date" }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true, mode: "date" }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).defaultNow(),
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

export const tiposEstoque = ["sem_controle", "unidade", "liquido", "preparado"] as const;
export type TipoEstoque = (typeof tiposEstoque)[number];
export const unidadesApresentacao = ["ml", "litro", "unidade", "caixa", "dose"] as const;
export type UnidadeApresentacao = (typeof unidadesApresentacao)[number];
export const tiposSaldoEstoque = ["unidades_fechadas", "volume_aberto_ml"] as const;
export type TipoSaldoEstoque = (typeof tiposSaldoEstoque)[number];
export const tiposMovimentoEstoque = ["saldo_inicial", "compra", "venda", "abertura_embalagem", "consumo_ficha", "estorno", "ajuste"] as const;
export type TipoMovimentoEstoque = (typeof tiposMovimentoEstoque)[number];
export const destinosRateio = ["pagamento_imediato", "comanda"] as const;
export type DestinoRateio = (typeof destinosRateio)[number];
export const statusCaixa = ["aberto", "fechado", "cancelado"] as const;
export type StatusCaixa = (typeof statusCaixa)[number];
export const tiposLancamentoComanda = ["debito", "credito"] as const;
export type TipoLancamentoComanda = (typeof tiposLancamentoComanda)[number];
export const statusConsumo = ["concluido", "estornado"] as const;
export type StatusConsumo = (typeof statusConsumo)[number];
export const statusRecebimento = ["confirmado", "estornado"] as const;
export type StatusRecebimento = (typeof statusRecebimento)[number];

export const produto = pgTable("produto", {
  id: serial("id").primaryKey(),
  nome: text("nome").notNull(),
  preco: doublePrecision("preco").notNull(),
  custoCentavos: bigint("custo_centavos", { mode: "number" }),
  codigoBarras: text("codigo_barras").unique(),
  categoria: text("categoria", { enum: categorias }).notNull().default("outro"),
  marca: text("marca"),
  tipoEstoque: text("tipo_estoque", { enum: tiposEstoque }).notNull().default("sem_controle"),
  conteudoEmbalagemMl: integer("conteudo_embalagem_ml"),
  volumeDoseMl: integer("volume_dose_ml"),
  // Unidades para produto unitário; volume total em ml para líquido.
  estoqueMinimo: integer("estoque_minimo").notNull().default(0),
  ativo: boolean("ativo").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => ({
  idx_barcode: index("idx_produto_barcode").on(table.codigoBarras),
  idx_ativo: index("idx_produto_ativo").on(table.ativo),
  minimo_nao_negativo: check("ck_produto_estoque_minimo", sql`${table.estoqueMinimo} >= 0`),
}));

export const cliente = pgTable("cliente", {
  id: serial("id").primaryKey(),
  nome: text("nome").notNull(),
  telefone: text("telefone"),
  ativo: boolean("ativo").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

export const statusComanda = ["aberta", "fechada", "cancelada"] as const;
export type StatusComanda = (typeof statusComanda)[number];

export const comanda = pgTable("comanda", {
  id: serial("id").primaryKey(),
  identificador: text("identificador").notNull(),
  clienteId: integer("cliente_id").references(() => cliente.id),
  status: text("status", { enum: statusComanda }).notNull().default("aberta"),
  total: doublePrecision("total").notNull().default(0),
  observacao: text("observacao"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  fechadaAt: timestamp("fechada_at", { withTimezone: true, mode: "date" }),
}, (table) => ({
  idx_status: index("idx_comanda_status").on(table.status),
  idx_created: index("idx_comanda_created").on(table.createdAt),
}));

export const comandaItem = pgTable("comanda_item", {
  id: serial("id").primaryKey(),
  comandaId: integer("comanda_id")
    .notNull()
    .references(() => comanda.id, { onDelete: "cascade" }),
  produtoId: integer("produto_id")
    .notNull()
    .references(() => produto.id),
  quantidade: integer("quantidade").notNull().default(1),
  precoUnitario: doublePrecision("preco_unitario").notNull(),
  subtotal: doublePrecision("subtotal").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

// ─── Venda Rápida (sem comanda) ───────────────────────────────────────────────

export const formasPagamento = ["dinheiro", "cartao", "pix"] as const;
export type FormaPagamento = (typeof formasPagamento)[number];
export const tiposCartao = ["debito", "credito"] as const;
export type TipoCartao = (typeof tiposCartao)[number];

export const venda = pgTable("venda", {
  id: serial("id").primaryKey(),
  // Subtotal bruto (soma dos itens, sem desconto)
  total: doublePrecision("total").notNull(),
  // Desconto — apenas UM dos dois é preenchido por venda
  descontoValor: doublePrecision("desconto_valor"),        // desconto fixo em R$
  descontoPercentual: doublePrecision("desconto_percentual"), // desconto em %
  // Total que o cliente efetivamente paga
  totalFinal: doublePrecision("total_final"),
  formaPagamento: text("forma_pagamento", { enum: formasPagamento }).notNull(),
  valorRecebido: doublePrecision("valor_recebido"),   // preenchido apenas quando dinheiro
  troco: doublePrecision("troco"),                    // preenchido apenas quando dinheiro
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => ({
  idx_created: index("idx_venda_created").on(table.createdAt),
}));

export const vendaItem = pgTable("venda_item", {
  id: serial("id").primaryKey(),
  vendaId: integer("venda_id")
    .notNull()
    .references(() => venda.id, { onDelete: "cascade" }),
  produtoId: integer("produto_id")
    .notNull()
    .references(() => produto.id),
  nomeProduto: text("nome_produto").notNull(),   // snapshot do nome no momento da venda
  quantidade: integer("quantidade").notNull().default(1),
  precoUnitario: doublePrecision("preco_unitario").notNull(),
  subtotal: doublePrecision("subtotal").notNull(),
});

// ─── Promoções ───────────────────────────────────────────────────────────────

export const tiposPromocao = ["valor", "percentual"] as const;
export type TipoPromocao = (typeof tiposPromocao)[number];

export const promocao = pgTable("promocao", {
  id: serial("id").primaryKey(),
  nome: text("nome").notNull(),
  tipo: text("tipo", { enum: tiposPromocao }).notNull(),
  valor: doublePrecision("valor").notNull(),
  // Datas como strings ISO "YYYY-MM-DD" — mais seguro no SQLite para comparação
  dataInicio: text("data_inicio").notNull(),
  dataFim: text("data_fim").notNull(),
  // Horários opcionais como "HH:MM" (24h)
  horaInicio: text("hora_inicio"),
  horaFim: text("hora_fim"),
  ativo: boolean("ativo").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

export const promocaoProduto = pgTable("promocao_produto", {
  id: serial("id").primaryKey(),
  promocaoId: integer("promocao_id")
    .notNull()
    .references(() => promocao.id, { onDelete: "cascade" }),
  produtoId: integer("produto_id")
    .notNull()
    .references(() => produto.id, { onDelete: "cascade" }),
});

// ─── Catálogo, ficha técnica e estoque ──────────────────────────────────────

export const produtoApresentacao = pgTable("produto_apresentacao", {
  id: serial("id").primaryKey(),
  produtoId: integer("produto_id").notNull().references(() => produto.id),
  nome: text("nome").notNull(),
  unidade: text("unidade", { enum: unidadesApresentacao }).notNull(),
  tipoSaldo: text("tipo_saldo", { enum: tiposSaldoEstoque }).notNull(),
  // Unidades por caixa; mililitros por litro ou dose; 1 para unidade/ml.
  fatorBase: integer("fator_base").notNull(),
  precoCentavos: bigint("preco_centavos", { mode: "number" }),
  ativo: boolean("ativo").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => ({
  idx_produto: index("idx_apresentacao_produto").on(table.produtoId),
  fator_positivo: check("ck_apresentacao_fator_positivo", sql`${table.fatorBase} > 0`),
}));

export const fichaTecnicaItem = pgTable("ficha_tecnica_item", {
  id: serial("id").primaryKey(),
  produtoPreparadoId: integer("produto_preparado_id").notNull().references(() => produto.id),
  ingredienteId: integer("ingrediente_id").notNull().references(() => produto.id),
  quantidadeMl: integer("quantidade_ml"),
  quantidadeUnidades: integer("quantidade_unidades"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => ({
  uq_item: uniqueIndex("uq_ficha_preparado_ingrediente").on(table.produtoPreparadoId, table.ingredienteId),
  quantidade_positiva: check("ck_ficha_quantidade_positiva", sql`(
    (${table.quantidadeMl} IS NOT NULL AND ${table.quantidadeMl} > 0 AND ${table.quantidadeUnidades} IS NULL)
    OR (${table.quantidadeUnidades} IS NOT NULL AND ${table.quantidadeUnidades} > 0 AND ${table.quantidadeMl} IS NULL)
  )`),
}));

export const movimentoEstoque = pgTable("movimento_estoque", {
  id: serial("id").primaryKey(),
  produtoId: integer("produto_id").notNull().references(() => produto.id),
  tipoSaldo: text("tipo_saldo", { enum: tiposSaldoEstoque }).notNull(),
  quantidadeBase: bigint("quantidade_base", { mode: "number" }).notNull(),
  tipoMovimento: text("tipo_movimento", { enum: tiposMovimentoEstoque }).notNull(),
  origemTipo: text("origem_tipo"),
  origemId: integer("origem_id"),
  movimentoEstornadoId: integer("movimento_estornado_id").references((): AnyPgColumn => movimentoEstoque.id),
  observacao: text("observacao"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => ({
  idx_saldo: index("idx_movimento_produto_saldo").on(table.produtoId, table.tipoSaldo),
  idx_origem: index("idx_movimento_origem").on(table.origemTipo, table.origemId),
  quantidade_nao_zero: check("ck_movimento_quantidade_nao_zero", sql`${table.quantidadeBase} <> 0`),
}));

// ─── Caixa, consumo, comandas e rateio ───────────────────────────────────────

export const caixaSessao = pgTable("caixa_sessao", {
  id: serial("id").primaryKey(),
  dataOperacional: text("data_operacional").notNull(),
  status: text("status", { enum: statusCaixa }).notNull().default("aberto"),
  fundoInicialCentavos: bigint("fundo_inicial_centavos", { mode: "number" }).notNull(),
  totalDinheiroCentavos: bigint("total_dinheiro_centavos", { mode: "number" }).notNull().default(0),
  totalPixCentavos: bigint("total_pix_centavos", { mode: "number" }).notNull().default(0),
  totalCartaoCentavos: bigint("total_cartao_centavos", { mode: "number" }).notNull().default(0),
  valorEsperadoDinheiroCentavos: bigint("valor_esperado_dinheiro_centavos", { mode: "number" }),
  valorContadoCentavos: bigint("valor_contado_centavos", { mode: "number" }),
  diferencaCentavos: bigint("diferenca_centavos", { mode: "number" }),
  observacaoFechamento: text("observacao_fechamento"),
  abertaAt: timestamp("aberta_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  fechadaAt: timestamp("fechada_at", { withTimezone: true, mode: "date" }),
  canceladaAt: timestamp("cancelada_at", { withTimezone: true, mode: "date" }),
  fechamentoCanceladoAt: timestamp("fechamento_cancelado_at", { withTimezone: true, mode: "date" }),
}, (table) => ({
  dataOperacionalAberta: uniqueIndex("caixa_sessao_data_operacional_ativa_unique").on(table.dataOperacional).where(sql`${table.status} = 'aberto'`),
}));

export const sangriaCaixa = pgTable("sangria_caixa", {
  id: serial("id").primaryKey(),
  caixaId: integer("caixa_id").notNull().references(() => caixaSessao.id),
  valorCentavos: bigint("valor_centavos", { mode: "number" }).notNull(),
  motivo: text("motivo").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => ({
  idx_caixa: index("idx_sangria_caixa").on(table.caixaId),
  valor_positivo: check("ck_sangria_valor_positivo", sql`${table.valorCentavos} > 0`),
}));

export const consumo = pgTable("consumo", {
  id: serial("id").primaryKey(),
  caixaId: integer("caixa_id").notNull().references(() => caixaSessao.id),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  requestFingerprint: text("request_fingerprint"),
  resultadoFinalSnapshotJson: text("resultado_final_snapshot_json"),
  status: text("status", { enum: statusConsumo }).notNull().default("concluido"),
  totalBrutoCentavos: bigint("total_bruto_centavos", { mode: "number" }).notNull(),
  descontoCentavos: bigint("desconto_centavos", { mode: "number" }).notNull().default(0),
  totalFinalCentavos: bigint("total_final_centavos", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  estornadoAt: timestamp("estornado_at", { withTimezone: true, mode: "date" }),
}, (table) => ({
  idx_caixa: index("idx_consumo_caixa").on(table.caixaId),
}));

export const consumoItem = pgTable("consumo_item", {
  id: serial("id").primaryKey(),
  consumoId: integer("consumo_id").notNull().references(() => consumo.id),
  produtoId: integer("produto_id").notNull().references(() => produto.id),
  apresentacaoId: integer("apresentacao_id").references(() => produtoApresentacao.id),
  nomeProduto: text("nome_produto").notNull(),
  quantidade: integer("quantidade").notNull(),
  precoUnitarioCentavos: bigint("preco_unitario_centavos", { mode: "number" }).notNull(),
  subtotalCentavos: bigint("subtotal_centavos", { mode: "number" }).notNull(),
  geloNovo: boolean("gelo_novo"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => ({
  idx_consumo: index("idx_consumo_item_consumo").on(table.consumoId),
  quantidade_positiva: check("ck_consumo_item_quantidade_positiva", sql`${table.quantidade} > 0`),
}));

export const consumoItemIngrediente = pgTable("consumo_item_ingrediente", {
  id: serial("id").primaryKey(),
  consumoItemId: integer("consumo_item_id").notNull().references(() => consumoItem.id),
  ingredienteId: integer("ingrediente_id").notNull().references(() => produto.id),
  nomeIngrediente: text("nome_ingrediente").notNull(),
  quantidadeMl: integer("quantidade_ml"),
  quantidadeUnidades: integer("quantidade_unidades"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => ({
  quantidade_positiva: check("ck_consumo_ingrediente_quantidade_positiva", sql`(
    (${table.quantidadeMl} IS NOT NULL AND ${table.quantidadeMl} > 0 AND ${table.quantidadeUnidades} IS NULL)
    OR (${table.quantidadeUnidades} IS NOT NULL AND ${table.quantidadeUnidades} > 0 AND ${table.quantidadeMl} IS NULL)
  )`),
}));

export const comandaLancamento = pgTable("comanda_lancamento", {
  id: serial("id").primaryKey(),
  comandaId: integer("comanda_id").notNull().references(() => comanda.id),
  tipo: text("tipo", { enum: tiposLancamentoComanda }).notNull(),
  valorCentavos: bigint("valor_centavos", { mode: "number" }).notNull(),
  descricao: text("descricao").notNull(),
  origemTipo: text("origem_tipo").notNull(),
  origemId: integer("origem_id"),
  estornaLancamentoId: integer("estorna_lancamento_id").references((): AnyPgColumn => comandaLancamento.id),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => ({
  idx_comanda: index("idx_lancamento_comanda").on(table.comandaId),
  valor_positivo: check("ck_lancamento_valor_positivo", sql`${table.valorCentavos} > 0`),
}));

export const rateio = pgTable("rateio", {
  id: serial("id").primaryKey(),
  consumoItemId: integer("consumo_item_id").notNull().references(() => consumoItem.id),
  destino: text("destino", { enum: destinosRateio }).notNull(),
  valorCentavos: bigint("valor_centavos", { mode: "number" }).notNull(),
  comandaId: integer("comanda_id").references(() => comanda.id),
  comandaLancamentoId: integer("comanda_lancamento_id").references(() => comandaLancamento.id),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => ({
  idx_item: index("idx_rateio_item").on(table.consumoItemId),
  valor_positivo: check("ck_rateio_valor_positivo", sql`${table.valorCentavos} > 0`),
}));

// ─── Recebimentos, compras e despesas ───────────────────────────────────────

export const recebimento = pgTable("recebimento", {
  id: serial("id").primaryKey(),
  caixaId: integer("caixa_id").notNull().references(() => caixaSessao.id),
  comandaId: integer("comanda_id").references(() => comanda.id),
  consumoId: integer("consumo_id").references(() => consumo.id),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  totalCentavos: bigint("total_centavos", { mode: "number" }).notNull(),
  valorRecebidoDinheiroCentavos: bigint("valor_recebido_dinheiro_centavos", { mode: "number" }),
  trocoCentavos: bigint("troco_centavos", { mode: "number" }),
  status: text("status", { enum: statusRecebimento }).notNull().default("confirmado"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  estornadoAt: timestamp("estornado_at", { withTimezone: true, mode: "date" }),
}, (table) => ({
  idx_caixa: index("idx_recebimento_caixa").on(table.caixaId),
}));

export const recebimentoParcela = pgTable("recebimento_parcela", {
  id: serial("id").primaryKey(),
  recebimentoId: integer("recebimento_id").notNull().references(() => recebimento.id),
  formaPagamento: text("forma_pagamento", { enum: formasPagamento }).notNull(),
  tipoCartao: text("tipo_cartao", { enum: tiposCartao }),
  valorCentavos: bigint("valor_centavos", { mode: "number" }).notNull(),
}, (table) => ({
  valor_positivo: check("ck_recebimento_parcela_valor_positivo", sql`${table.valorCentavos} > 0`),
}));

export const compraEstoque = pgTable("compra_estoque", {
  id: serial("id").primaryKey(),
  idempotencyKey: text("idempotency_key").unique(),
  requestFingerprint: text("request_fingerprint"),
  data: text("data").notNull(),
  custoTotalCentavos: bigint("custo_total_centavos", { mode: "number" }).notNull(),
  observacao: text("observacao"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

export const compraEstoqueItem = pgTable("compra_estoque_item", {
  id: serial("id").primaryKey(),
  compraId: integer("compra_id").notNull().references(() => compraEstoque.id),
  produtoId: integer("produto_id").notNull().references(() => produto.id),
  apresentacaoId: integer("apresentacao_id").notNull().references(() => produtoApresentacao.id),
  quantidade: integer("quantidade").notNull(),
  quantidadeBase: bigint("quantidade_base", { mode: "number" }).notNull(),
}, (table) => ({
  quantidade_positiva: check("ck_compra_item_quantidade_positiva", sql`${table.quantidade} > 0`),
  base_positiva: check("ck_compra_item_base_positiva", sql`${table.quantidadeBase} > 0`),
}));

export const despesa = pgTable("despesa", {
  id: serial("id").primaryKey(),
  descricao: text("descricao").notNull(),
  categoria: text("categoria").notNull(),
  valorCentavos: bigint("valor_centavos", { mode: "number" }).notNull(),
  data: text("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => ({
  valor_positivo: check("ck_despesa_valor_positivo", sql`${table.valorCentavos} > 0`),
}));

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
export type Cliente = typeof cliente.$inferSelect;
export type NovoCliente = typeof cliente.$inferInsert;
export type ProdutoApresentacao = typeof produtoApresentacao.$inferSelect;
export type NovaProdutoApresentacao = typeof produtoApresentacao.$inferInsert;
export type FichaTecnicaItem = typeof fichaTecnicaItem.$inferSelect;
export type NovoFichaTecnicaItem = typeof fichaTecnicaItem.$inferInsert;
export type MovimentoEstoque = typeof movimentoEstoque.$inferSelect;
export type NovoMovimentoEstoque = typeof movimentoEstoque.$inferInsert;
export type CaixaSessao = typeof caixaSessao.$inferSelect;
export type NovaCaixaSessao = typeof caixaSessao.$inferInsert;
export type SangriaCaixa = typeof sangriaCaixa.$inferSelect;
export type NovaSangriaCaixa = typeof sangriaCaixa.$inferInsert;
export type Consumo = typeof consumo.$inferSelect;
export type NovoConsumo = typeof consumo.$inferInsert;
export type ConsumoItem = typeof consumoItem.$inferSelect;
export type NovoConsumoItem = typeof consumoItem.$inferInsert;
export type ConsumoItemIngrediente = typeof consumoItemIngrediente.$inferSelect;
export type NovoConsumoItemIngrediente = typeof consumoItemIngrediente.$inferInsert;
export type ComandaLancamento = typeof comandaLancamento.$inferSelect;
export type NovoComandaLancamento = typeof comandaLancamento.$inferInsert;
export type Rateio = typeof rateio.$inferSelect;
export type NovoRateio = typeof rateio.$inferInsert;
export type Recebimento = typeof recebimento.$inferSelect;
export type NovoRecebimento = typeof recebimento.$inferInsert;
export type RecebimentoParcela = typeof recebimentoParcela.$inferSelect;
export type NovoRecebimentoParcela = typeof recebimentoParcela.$inferInsert;
export type CompraEstoque = typeof compraEstoque.$inferSelect;
export type NovaCompraEstoque = typeof compraEstoque.$inferInsert;
export type CompraEstoqueItem = typeof compraEstoqueItem.$inferSelect;
export type NovoCompraEstoqueItem = typeof compraEstoqueItem.$inferInsert;
export type Despesa = typeof despesa.$inferSelect;
export type NovaDespesa = typeof despesa.$inferInsert;
