DROP INDEX IF EXISTS "caixa_sessao_data_operacional_ativa_unique";
--> statement-breakpoint
CREATE UNIQUE INDEX "caixa_sessao_data_operacional_ativa_unique"
  ON "caixa_sessao" ("data_operacional")
  WHERE "status" = 'aberto';
