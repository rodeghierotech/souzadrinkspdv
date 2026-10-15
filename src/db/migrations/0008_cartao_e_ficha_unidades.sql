ALTER TABLE `recebimento_parcela` ADD `tipo_cartao` text CHECK (`tipo_cartao` IN ('debito', 'credito'));
--> statement-breakpoint
PRAGMA foreign_keys=OFF;
--> statement-breakpoint
CREATE TABLE `ficha_tecnica_item_nova` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `produto_preparado_id` integer NOT NULL REFERENCES `produto`(`id`),
  `ingrediente_id` integer NOT NULL REFERENCES `produto`(`id`),
  `quantidade_ml` integer,
  `quantidade_unidades` integer,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL,
  CONSTRAINT `ck_ficha_quantidade_positiva` CHECK ((`quantidade_ml` IS NOT NULL AND `quantidade_ml` > 0 AND `quantidade_unidades` IS NULL) OR (`quantidade_unidades` IS NOT NULL AND `quantidade_unidades` > 0 AND `quantidade_ml` IS NULL))
);
--> statement-breakpoint
INSERT INTO `ficha_tecnica_item_nova` (`id`, `produto_preparado_id`, `ingrediente_id`, `quantidade_ml`, `quantidade_unidades`, `created_at`)
SELECT `id`, `produto_preparado_id`, `ingrediente_id`, `quantidade_ml`, NULL, `created_at` FROM `ficha_tecnica_item`;
--> statement-breakpoint
DROP TABLE `ficha_tecnica_item`;
--> statement-breakpoint
ALTER TABLE `ficha_tecnica_item_nova` RENAME TO `ficha_tecnica_item`;
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_ficha_preparado_ingrediente` ON `ficha_tecnica_item` (`produto_preparado_id`, `ingrediente_id`);
--> statement-breakpoint
CREATE TABLE `consumo_item_ingrediente_nova` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `consumo_item_id` integer NOT NULL REFERENCES `consumo_item`(`id`),
  `ingrediente_id` integer NOT NULL REFERENCES `produto`(`id`),
  `nome_ingrediente` text NOT NULL,
  `quantidade_ml` integer,
  `quantidade_unidades` integer,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL,
  CONSTRAINT `ck_consumo_ingrediente_quantidade_positiva` CHECK ((`quantidade_ml` IS NOT NULL AND `quantidade_ml` > 0 AND `quantidade_unidades` IS NULL) OR (`quantidade_unidades` IS NOT NULL AND `quantidade_unidades` > 0 AND `quantidade_ml` IS NULL))
);
--> statement-breakpoint
INSERT INTO `consumo_item_ingrediente_nova` (`id`, `consumo_item_id`, `ingrediente_id`, `nome_ingrediente`, `quantidade_ml`, `quantidade_unidades`, `created_at`)
SELECT `id`, `consumo_item_id`, `ingrediente_id`, `nome_ingrediente`, `quantidade_ml`, NULL, `created_at` FROM `consumo_item_ingrediente`;
--> statement-breakpoint
DROP TABLE `consumo_item_ingrediente`;
--> statement-breakpoint
ALTER TABLE `consumo_item_ingrediente_nova` RENAME TO `consumo_item_ingrediente`;
--> statement-breakpoint
PRAGMA foreign_keys=ON;
