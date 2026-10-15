ALTER TABLE `produto` ADD COLUMN `custo_centavos` integer CHECK (`custo_centavos` >= 0);
