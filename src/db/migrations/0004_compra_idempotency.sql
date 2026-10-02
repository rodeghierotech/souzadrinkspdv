ALTER TABLE `compra_estoque` ADD COLUMN `idempotency_key` text;
--> statement-breakpoint
ALTER TABLE `compra_estoque` ADD COLUMN `request_fingerprint` text;
--> statement-breakpoint
CREATE UNIQUE INDEX `compra_estoque_idempotency_key_unique` ON `compra_estoque` (`idempotency_key`);
