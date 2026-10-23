CREATE TABLE "sangria_caixa" (
  "id" serial PRIMARY KEY NOT NULL,
  "caixa_id" integer NOT NULL REFERENCES "caixa_sessao"("id"),
  "valor_centavos" bigint NOT NULL,
  "motivo" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "ck_sangria_valor_positivo" CHECK ("valor_centavos" > 0)
);
--> statement-breakpoint
CREATE INDEX "idx_sangria_caixa" ON "sangria_caixa" USING btree ("caixa_id");
