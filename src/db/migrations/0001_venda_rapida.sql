CREATE TABLE `venda` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `total` real NOT NULL,
  `forma_pagamento` text NOT NULL,
  `valor_recebido` real,
  `troco` real,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `venda_item` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `venda_id` integer NOT NULL,
  `produto_id` integer NOT NULL,
  `nome_produto` text NOT NULL,
  `quantidade` integer DEFAULT 1 NOT NULL,
  `preco_unitario` real NOT NULL,
  `subtotal` real NOT NULL,
  FOREIGN KEY (`venda_id`) REFERENCES `venda`(`id`) ON DELETE cascade,
  FOREIGN KEY (`produto_id`) REFERENCES `produto`(`id`)
);
