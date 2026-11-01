import { sqliteTable, text, integer, real, index, uniqueIndex, check, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";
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

export const produto = sqliteTable("produto", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nome: text("nome").notNull(),
  preco: real("preco").notNull(),
  custoCentavos: integer("custo_centavos"),
  codigoBarras: text("codigo_barras").unique(),
  categoria: text("categoria", { enum: categorias }).notNull().default("outro"),
  marca: text("marca"),
  tipoEstoque: text("tipo_estoque", { enum: tiposEstoque }).notNull().default("sem_controle"),
  conteudoEmbalagemMl: integer("conteudo_embalagem_ml"),
  volumeDoseMl: integer("volume_dose_ml"),
  // Unidades para produto unitário; volume total em ml para líquido.
  estoqueMinimo: integer("estoque_minimo").notNull().default(0),
  ativo: integer("ativo", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (table) => ({
  idx_barcode: index("idx_produto_barcode").on(table.codigoBarras),
  idx_ativo: index("idx_produto_ativo").on(table.ativo),
  minimo_nao_negativo: check("ck_produto_estoque_minimo", sql`${table.estoqueMinimo} >= 0`),
}));

export const cliente = sqliteTable("cliente", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nome: text("nome").notNull(),
  telefone: text("telefone"),
  ativo: integer("ativo", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const statusComanda = ["aberta", "fechada", "cancelada"] as const;
export type StatusComanda = (typeof statusComanda)[number];

export const comanda = sqliteTable("comanda", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  identificador: text("identificador").notNull(),
  clienteId: integer("cliente_id").references(() => cliente.id),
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
export const tiposCartao = ["debito", "credito"] as const;
export type TipoCartao = (typeof tiposCartao)[number];

export const venda = sqliteTable("venda", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Subtotal bruto (soma dos itens, sem desconto)
  total: real("total").notNull(),
  // Desconto — apenas UM dos dois é preenchido por venda
  descontoValor: real("desconto_valor"),        // desconto fixo em R$
  descontoPercentual: real("desconto_percentual"), // desconto em %
  // Total que o cliente efetivamente paga
  totalFinal: real("total_final"),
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

// ─── Catálogo, ficha técnica e estoque ──────────────────────────────────────

export const produtoApresentacao = sqliteTable("produto_apresentacao", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  produtoId: integer("produto_id").notNull().references(() => produto.id),
  nome: text("nome").notNull(),
  unidade: text("unidade", { enum: unidadesApresentacao }).notNull(),
  tipoSaldo: text("tipo_saldo", { enum: tiposSaldoEstoque }).notNull(),
  // Unidades por caixa; mililitros por litro ou dose; 1 para unidade/ml.
  fatorBase: integer("fator_base").notNull(),
  precoCentavos: integer("preco_centavos"),
  ativo: integer("ativo", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (table) => ({
  idx_produto: index("idx_apresentacao_produto").on(table.produtoId),
  fator_positivo: check("ck_apresentacao_fator_positivo", sql`${table.fatorBase} > 0`),
}));

export const fichaTecnicaItem = sqliteTable("ficha_tecnica_item", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  produtoPreparadoId: integer("produto_preparado_id").notNull().references(() => produto.id),
  ingredienteId: integer("ingrediente_id").notNull().references(() => produto.id),
  quantidadeMl: integer("quantidade_ml"),
  quantidadeUnidades: integer("quantidade_unidades"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (table) => ({
  uq_item: uniqueIndex("uq_ficha_preparado_ingrediente").on(table.produtoPreparadoId, table.ingredienteId),
  quantidade_positiva: check("ck_ficha_quantidade_positiva", sql`(
    (${table.quantidadeMl} IS NOT NULL AND ${table.quantidadeMl} > 0 AND ${table.quantidadeUnidades} IS NULL)
    OR (${table.quantidadeUnidades} IS NOT NULL AND ${table.quantidadeUnidades} > 0 AND ${table.quantidadeMl} IS NULL)
  )`),
}));

export const movimentoEstoque = sqliteTable("movimento_estoque", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  produtoId: integer("produto_id").notNull().references(() => produto.id),
  tipoSaldo: text("tipo_saldo", { enum: tiposSaldoEstoque }).notNull(),
  quantidadeBase: integer("quantidade_base").notNull(),
  tipoMovimento: text("tipo_movimento", { enum: tiposMovimentoEstoque }).notNull(),
  origemTipo: text("origem_tipo"),
  origemId: integer("origem_id"),
  movimentoEstornadoId: integer("movimento_estornado_id").references((): AnySQLiteColumn => movimentoEstoque.id),
  observacao: text("observacao"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (table) => ({
  idx_saldo: index("idx_movimento_produto_saldo").on(table.produtoId, table.tipoSaldo),
  idx_origem: index("idx_movimento_origem").on(table.origemTipo, table.origemId),
  quantidade_nao_zero: check("ck_movimento_quantidade_nao_zero", sql`${table.quantidadeBase} <> 0`),
}));

// ─── Caixa, consumo, comandas e rateio ───────────────────────────────────────

export const caixaSessao = sqliteTable("caixa_sessao", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  dataOperacional: text("data_operacional").notNull(),
  status: text("status", { enum: statusCaixa }).notNull().default("aberto"),
  fundoInicialCentavos: integer("fundo_inicial_centavos").notNull(),
  totalDinheiroCentavos: integer("total_dinheiro_centavos").notNull().default(0),
  totalPixCentavos: integer("total_pix_centavos").notNull().default(0),
  totalCartaoCentavos: integer("total_cartao_centavos").notNull().default(0),
  valorEsperadoDinheiroCentavos: integer("valor_esperado_dinheiro_centavos"),
  valorContadoCentavos: integer("valor_contado_centavos"),
  diferencaCentavos: integer("diferenca_centavos"),
  observacaoFechamento: text("observacao_fechamento"),
  abertaAt: integer("aberta_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  fechadaAt: integer("fechada_at", { mode: "timestamp" }),
  canceladaAt: integer("cancelada_at", { mode: "timestamp" }),
  fechamentoCanceladoAt: integer("fechamento_cancelado_at", { mode: "timestamp" }),
}, (table) => ({
  dataOperacionalAberta: uniqueIndex("caixa_sessao_data_operacional_ativa_unique").on(table.dataOperacional).where(sql`${table.status} = 'aberto'`),
}));

export const consumo = sqliteTable("consumo", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  caixaId: integer("caixa_id").notNull().references(() => caixaSessao.id),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  requestFingerprint: text("request_fingerprint"),
  resultadoFinalSnapshotJson: text("resultado_final_snapshot_json"),
  status: text("status", { enum: statusConsumo }).notNull().default("concluido"),
  totalBrutoCentavos: integer("total_bruto_centavos").notNull(),
  descontoCentavos: integer("desconto_centavos").notNull().default(0),
  totalFinalCentavos: integer("total_final_centavos").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  estornadoAt: integer("estornado_at", { mode: "timestamp" }),
}, (table) => ({
  idx_caixa: index("idx_consumo_caixa").on(table.caixaId),
}));

export const consumoItem = sqliteTable("consumo_item", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  consumoId: integer("consumo_id").notNull().references(() => consumo.id),
  produtoId: integer("produto_id").notNull().references(() => produto.id),
  apresentacaoId: integer("apresentacao_id").references(() => produtoApresentacao.id),
  nomeProduto: text("nome_produto").notNull(),
  quantidade: integer("quantidade").notNull(),
  precoUnitarioCentavos: integer("preco_unitario_centavos").notNull(),
  subtotalCentavos: integer("subtotal_centavos").notNull(),
  geloNovo: integer("gelo_novo", { mode: "boolean" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (table) => ({
  idx_consumo: index("idx_consumo_item_consumo").on(table.consumoId),
  quantidade_positiva: check("ck_consumo_item_quantidade_positiva", sql`${table.quantidade} > 0`),
}));

export const consumoItemIngrediente = sqliteTable("consumo_item_ingrediente", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  consumoItemId: integer("consumo_item_id").notNull().references(() => consumoItem.id),
  ingredienteId: integer("ingrediente_id").notNull().references(() => produto.id),
  nomeIngrediente: text("nome_ingrediente").notNull(),
  quantidadeMl: integer("quantidade_ml"),
  quantidadeUnidades: integer("quantidade_unidades"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (table) => ({
  quantidade_positiva: check("ck_consumo_ingrediente_quantidade_positiva", sql`(
    (${table.quantidadeMl} IS NOT NULL AND ${table.quantidadeMl} > 0 AND ${table.quantidadeUnidades} IS NULL)
    OR (${table.quantidadeUnidades} IS NOT NULL AND ${table.quantidadeUnidades} > 0 AND ${table.quantidadeMl} IS NULL)
  )`),
}));

export const comandaLancamento = sqliteTable("comanda_lancamento", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  comandaId: integer("comanda_id").notNull().references(() => comanda.id),
  tipo: text("tipo", { enum: tiposLancamentoComanda }).notNull(),
  valorCentavos: integer("valor_centavos").notNull(),
  descricao: text("descricao").notNull(),
  origemTipo: text("origem_tipo").notNull(),
  origemId: integer("origem_id"),
  estornaLancamentoId: integer("estorna_lancamento_id").references((): AnySQLiteColumn => comandaLancamento.id),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (table) => ({
  idx_comanda: index("idx_lancamento_comanda").on(table.comandaId),
  valor_positivo: check("ck_lancamento_valor_positivo", sql`${table.valorCentavos} > 0`),
}));

export const rateio = sqliteTable("rateio", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  consumoItemId: integer("consumo_item_id").notNull().references(() => consumoItem.id),
  destino: text("destino", { enum: destinosRateio }).notNull(),
  valorCentavos: integer("valor_centavos").notNull(),
  comandaId: integer("comanda_id").references(() => comanda.id),
  comandaLancamentoId: integer("comanda_lancamento_id").references(() => comandaLancamento.id),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (table) => ({
  idx_item: index("idx_rateio_item").on(table.consumoItemId),
  valor_positivo: check("ck_rateio_valor_positivo", sql`${table.valorCentavos} > 0`),
}));

// ─── Recebimentos, compras e despesas ───────────────────────────────────────

export const recebimento = sqliteTable("recebimento", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  caixaId: integer("caixa_id").notNull().references(() => caixaSessao.id),
  comandaId: integer("comanda_id").references(() => comanda.id),
  consumoId: integer("consumo_id").references(() => consumo.id),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  totalCentavos: integer("total_centavos").notNull(),
  valorRecebidoDinheiroCentavos: integer("valor_recebido_dinheiro_centavos"),
  trocoCentavos: integer("troco_centavos"),
  status: text("status", { enum: statusRecebimento }).notNull().default("confirmado"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  estornadoAt: integer("estornado_at", { mode: "timestamp" }),
}, (table) => ({
  idx_caixa: index("idx_recebimento_caixa").on(table.caixaId),
}));

export const recebimentoParcela = sqliteTable("recebimento_parcela", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  recebimentoId: integer("recebimento_id").notNull().references(() => recebimento.id),
  formaPagamento: text("forma_pagamento", { enum: formasPagamento }).notNull(),
  tipoCartao: text("tipo_cartao", { enum: tiposCartao }),
  valorCentavos: integer("valor_centavos").notNull(),
}, (table) => ({
  valor_positivo: check("ck_recebimento_parcela_valor_positivo", sql`${table.valorCentavos} > 0`),
}));

export const compraEstoque = sqliteTable("compra_estoque", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  idempotencyKey: text("idempotency_key").unique(),
  requestFingerprint: text("request_fingerprint"),
  data: text("data").notNull(),
  custoTotalCentavos: integer("custo_total_centavos").notNull(),
  observacao: text("observacao"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const compraEstoqueItem = sqliteTable("compra_estoque_item", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  compraId: integer("compra_id").notNull().references(() => compraEstoque.id),
  produtoId: integer("produto_id").notNull().references(() => produto.id),
  apresentacaoId: integer("apresentacao_id").notNull().references(() => produtoApresentacao.id),
  quantidade: integer("quantidade").notNull(),
  quantidadeBase: integer("quantidade_base").notNull(),
}, (table) => ({
  quantidade_positiva: check("ck_compra_item_quantidade_positiva", sql`${table.quantidade} > 0`),
  base_positiva: check("ck_compra_item_base_positiva", sql`${table.quantidadeBase} > 0`),
}));

export const despesa = sqliteTable("despesa", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  descricao: text("descricao").notNull(),
  categoria: text("categoria").notNull(),
  valorCentavos: integer("valor_centavos").notNull(),
  data: text("data").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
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
