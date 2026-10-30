ALTER TABLE "caixa_sessao" DROP CONSTRAINT IF EXISTS "caixa_sessao_data_operacional_unique";
--> statement-breakpoint
ALTER TABLE "caixa_sessao" ADD COLUMN IF NOT EXISTS "cancelada_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "caixa_sessao" ADD COLUMN IF NOT EXISTS "fechamento_cancelado_at" timestamp with time zone;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "caixa_sessao_data_operacional_ativa_unique"
  ON "caixa_sessao" ("data_operacional")
  WHERE "status" <> 'cancelado';
