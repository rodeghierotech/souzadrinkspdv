ALTER TABLE `produto` ADD COLUMN `estoque_minimo` integer NOT NULL DEFAULT 0 CHECK (`estoque_minimo` >= 0);
