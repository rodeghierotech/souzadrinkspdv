ALTER TABLE `produto` ADD COLUMN `marca` text;
--> statement-breakpoint
ALTER TABLE `produto` ADD COLUMN `tipo_estoque` text DEFAULT 'sem_controle' NOT NULL;
--> statement-breakpoint
ALTER TABLE `produto` ADD COLUMN `conteudo_embalagem_ml` integer;
--> statement-breakpoint
ALTER TABLE `produto` ADD COLUMN `volume_dose_ml` integer;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_produto_barcode` ON `produto` (`codigo_barras`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_produto_ativo` ON `produto` (`ativo`);
--> statement-breakpoint
CREATE TABLE `cliente` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `nome` text NOT NULL,
  `telefone` text,
  `ativo` integer DEFAULT true NOT NULL,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL,
  `updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `comanda` ADD COLUMN `cliente_id` integer REFERENCES `cliente`(`id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_comanda_status` ON `comanda` (`status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_comanda_created` ON `comanda` (`created_at`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_venda_created` ON `venda` (`created_at`);
--> statement-breakpoint
CREATE TABLE `produto_apresentacao` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `produto_id` integer NOT NULL REFERENCES `produto`(`id`),
  `nome` text NOT NULL,
  `unidade` text NOT NULL,
  `tipo_saldo` text NOT NULL,
  `fator_base` integer NOT NULL CONSTRAINT `ck_apresentacao_fator_positivo` CHECK (`fator_base` > 0),
  `ativo` integer DEFAULT true NOT NULL,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_apresentacao_produto` ON `produto_apresentacao` (`produto_id`);
--> statement-breakpoint
CREATE TABLE `ficha_tecnica_item` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `produto_preparado_id` integer NOT NULL REFERENCES `produto`(`id`),
  `ingrediente_id` integer NOT NULL REFERENCES `produto`(`id`),
  `quantidade_ml` integer NOT NULL CONSTRAINT `ck_ficha_quantidade_positiva` CHECK (`quantidade_ml` > 0),
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_ficha_preparado_ingrediente` ON `ficha_tecnica_item` (`produto_preparado_id`, `ingrediente_id`);
--> statement-breakpoint
CREATE TABLE `movimento_estoque` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `produto_id` integer NOT NULL REFERENCES `produto`(`id`),
  `tipo_saldo` text NOT NULL,
  `quantidade_base` integer NOT NULL CONSTRAINT `ck_movimento_quantidade_nao_zero` CHECK (`quantidade_base` <> 0),
  `tipo_movimento` text NOT NULL,
  `origem_tipo` text,
  `origem_id` integer,
  `movimento_estornado_id` integer REFERENCES `movimento_estoque`(`id`),
  `observacao` text,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_movimento_produto_saldo` ON `movimento_estoque` (`produto_id`, `tipo_saldo`);
--> statement-breakpoint
CREATE INDEX `idx_movimento_origem` ON `movimento_estoque` (`origem_tipo`, `origem_id`);
--> statement-breakpoint
CREATE TABLE `caixa_sessao` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `data_operacional` text NOT NULL,
  `status` text DEFAULT 'aberto' NOT NULL,
  `fundo_inicial_centavos` integer NOT NULL,
  `total_dinheiro_centavos` integer DEFAULT 0 NOT NULL,
  `total_pix_centavos` integer DEFAULT 0 NOT NULL,
  `total_cartao_centavos` integer DEFAULT 0 NOT NULL,
  `valor_esperado_dinheiro_centavos` integer,
  `valor_contado_centavos` integer,
  `diferenca_centavos` integer,
  `observacao_fechamento` text,
  `aberta_at` integer DEFAULT (unixepoch()) NOT NULL,
  `fechada_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `caixa_sessao_data_operacional_unique` ON `caixa_sessao` (`data_operacional`);
--> statement-breakpoint
CREATE TABLE `consumo` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `caixa_id` integer NOT NULL REFERENCES `caixa_sessao`(`id`),
  `idempotency_key` text NOT NULL,
  `status` text DEFAULT 'concluido' NOT NULL,
  `total_bruto_centavos` integer NOT NULL,
  `desconto_centavos` integer DEFAULT 0 NOT NULL,
  `total_final_centavos` integer NOT NULL,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL,
  `estornado_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `consumo_idempotency_key_unique` ON `consumo` (`idempotency_key`);
--> statement-breakpoint
CREATE INDEX `idx_consumo_caixa` ON `consumo` (`caixa_id`);
--> statement-breakpoint
CREATE TABLE `consumo_item` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `consumo_id` integer NOT NULL REFERENCES `consumo`(`id`),
  `produto_id` integer NOT NULL REFERENCES `produto`(`id`),
  `apresentacao_id` integer REFERENCES `produto_apresentacao`(`id`),
  `nome_produto` text NOT NULL,
  `quantidade` integer NOT NULL CONSTRAINT `ck_consumo_item_quantidade_positiva` CHECK (`quantidade` > 0),
  `preco_unitario_centavos` integer NOT NULL,
  `subtotal_centavos` integer NOT NULL,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_consumo_item_consumo` ON `consumo_item` (`consumo_id`);
--> statement-breakpoint
CREATE TABLE `consumo_item_ingrediente` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `consumo_item_id` integer NOT NULL REFERENCES `consumo_item`(`id`),
  `ingrediente_id` integer NOT NULL REFERENCES `produto`(`id`),
  `nome_ingrediente` text NOT NULL,
  `quantidade_ml` integer NOT NULL CONSTRAINT `ck_consumo_ingrediente_quantidade_positiva` CHECK (`quantidade_ml` > 0),
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `comanda_lancamento` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `comanda_id` integer NOT NULL REFERENCES `comanda`(`id`),
  `tipo` text NOT NULL,
  `valor_centavos` integer NOT NULL CONSTRAINT `ck_lancamento_valor_positivo` CHECK (`valor_centavos` > 0),
  `descricao` text NOT NULL,
  `origem_tipo` text NOT NULL,
  `origem_id` integer,
  `estorna_lancamento_id` integer REFERENCES `comanda_lancamento`(`id`),
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_lancamento_comanda` ON `comanda_lancamento` (`comanda_id`);
--> statement-breakpoint
CREATE TABLE `rateio` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `consumo_item_id` integer NOT NULL REFERENCES `consumo_item`(`id`),
  `destino` text NOT NULL,
  `valor_centavos` integer NOT NULL CONSTRAINT `ck_rateio_valor_positivo` CHECK (`valor_centavos` > 0),
  `comanda_id` integer REFERENCES `comanda`(`id`),
  `comanda_lancamento_id` integer REFERENCES `comanda_lancamento`(`id`),
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_rateio_item` ON `rateio` (`consumo_item_id`);
--> statement-breakpoint
CREATE TABLE `recebimento` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `caixa_id` integer NOT NULL REFERENCES `caixa_sessao`(`id`),
  `comanda_id` integer REFERENCES `comanda`(`id`),
  `consumo_id` integer REFERENCES `consumo`(`id`),
  `idempotency_key` text NOT NULL,
  `total_centavos` integer NOT NULL,
  `valor_recebido_dinheiro_centavos` integer,
  `troco_centavos` integer,
  `status` text DEFAULT 'confirmado' NOT NULL,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL,
  `estornado_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recebimento_idempotency_key_unique` ON `recebimento` (`idempotency_key`);
--> statement-breakpoint
CREATE INDEX `idx_recebimento_caixa` ON `recebimento` (`caixa_id`);
--> statement-breakpoint
CREATE TABLE `recebimento_parcela` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `recebimento_id` integer NOT NULL REFERENCES `recebimento`(`id`),
  `forma_pagamento` text NOT NULL,
  `valor_centavos` integer NOT NULL CONSTRAINT `ck_recebimento_parcela_valor_positivo` CHECK (`valor_centavos` > 0)
);
--> statement-breakpoint
CREATE TABLE `compra_estoque` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `idempotency_key` text NOT NULL,
  `data` text NOT NULL,
  `custo_total_centavos` integer NOT NULL,
  `observacao` text,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `compra_estoque_idempotency_key_unique` ON `compra_estoque` (`idempotency_key`);
--> statement-breakpoint
CREATE TABLE `compra_estoque_item` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `compra_id` integer NOT NULL REFERENCES `compra_estoque`(`id`),
  `produto_id` integer NOT NULL REFERENCES `produto`(`id`),
  `apresentacao_id` integer NOT NULL REFERENCES `produto_apresentacao`(`id`),
  `quantidade` integer NOT NULL CONSTRAINT `ck_compra_item_quantidade_positiva` CHECK (`quantidade` > 0),
  `quantidade_base` integer NOT NULL CONSTRAINT `ck_compra_item_base_positiva` CHECK (`quantidade_base` > 0)
);
--> statement-breakpoint
CREATE TABLE `despesa` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `descricao` text NOT NULL,
  `categoria` text NOT NULL,
  `valor_centavos` integer NOT NULL CONSTRAINT `ck_despesa_valor_positivo` CHECK (`valor_centavos` > 0),
  `data` text NOT NULL,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
INSERT INTO `cliente` (`id`, `nome`, `telefone`, `ativo`, `created_at`, `updated_at`)
SELECT `id`, `identificador`, NULL, true, `created_at`, (unixepoch())
FROM `comanda` WHERE `status` = 'aberta';
--> statement-breakpoint
UPDATE `comanda` SET `cliente_id` = `id` WHERE `status` = 'aberta';
--> statement-breakpoint
INSERT INTO `comanda_lancamento` (`comanda_id`, `tipo`, `valor_centavos`, `descricao`, `origem_tipo`, `origem_id`, `created_at`)
SELECT `id`, 'debito', CAST(ROUND(`total` * 100) AS integer), 'Saldo legado', 'saldo_legado', `id`, `created_at`
FROM `comanda` WHERE `status` = 'aberta' AND CAST(ROUND(`total` * 100) AS integer) > 0;
