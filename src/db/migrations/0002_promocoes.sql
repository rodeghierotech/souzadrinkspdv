CREATE TABLE `promocao` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `nome` text NOT NULL,
  `tipo` text NOT NULL,
  `valor` real NOT NULL,
  `data_inicio` text NOT NULL,
  `data_fim` text NOT NULL,
  `hora_inicio` text,
  `hora_fim` text,
  `ativo` integer DEFAULT true NOT NULL,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `promocao_produto` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `promocao_id` integer NOT NULL,
  `produto_id` integer NOT NULL,
  FOREIGN KEY (`promocao_id`) REFERENCES `promocao`(`id`) ON DELETE cascade,
  FOREIGN KEY (`produto_id`) REFERENCES `produto`(`id`) ON DELETE cascade
);
