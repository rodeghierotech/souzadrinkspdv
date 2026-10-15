CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "caixa_sessao" (
	"id" serial PRIMARY KEY NOT NULL,
	"data_operacional" text NOT NULL,
	"status" text DEFAULT 'aberto' NOT NULL,
	"fundo_inicial_centavos" integer NOT NULL,
	"total_dinheiro_centavos" integer DEFAULT 0 NOT NULL,
	"total_pix_centavos" integer DEFAULT 0 NOT NULL,
	"total_cartao_centavos" integer DEFAULT 0 NOT NULL,
	"valor_esperado_dinheiro_centavos" integer,
	"valor_contado_centavos" integer,
	"diferenca_centavos" integer,
	"observacao_fechamento" text,
	"aberta_at" timestamp with time zone DEFAULT now() NOT NULL,
	"fechada_at" timestamp with time zone,
	CONSTRAINT "caixa_sessao_data_operacional_unique" UNIQUE("data_operacional")
);
--> statement-breakpoint
CREATE TABLE "cliente" (
	"id" serial PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"telefone" text,
	"ativo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "comanda" (
	"id" serial PRIMARY KEY NOT NULL,
	"identificador" text NOT NULL,
	"cliente_id" integer,
	"status" text DEFAULT 'aberta' NOT NULL,
	"total" double precision DEFAULT 0 NOT NULL,
	"observacao" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"fechada_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "comanda_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"comanda_id" integer NOT NULL,
	"produto_id" integer NOT NULL,
	"quantidade" integer DEFAULT 1 NOT NULL,
	"preco_unitario" double precision NOT NULL,
	"subtotal" double precision NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "comanda_lancamento" (
	"id" serial PRIMARY KEY NOT NULL,
	"comanda_id" integer NOT NULL,
	"tipo" text NOT NULL,
	"valor_centavos" integer NOT NULL,
	"descricao" text NOT NULL,
	"origem_tipo" text NOT NULL,
	"origem_id" integer,
	"estorna_lancamento_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_lancamento_valor_positivo" CHECK ("comanda_lancamento"."valor_centavos" > 0)
);
--> statement-breakpoint
CREATE TABLE "compra_estoque" (
	"id" serial PRIMARY KEY NOT NULL,
	"idempotency_key" text,
	"request_fingerprint" text,
	"data" text NOT NULL,
	"custo_total_centavos" integer NOT NULL,
	"observacao" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "compra_estoque_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "compra_estoque_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"compra_id" integer NOT NULL,
	"produto_id" integer NOT NULL,
	"apresentacao_id" integer NOT NULL,
	"quantidade" integer NOT NULL,
	"quantidade_base" integer NOT NULL,
	CONSTRAINT "ck_compra_item_quantidade_positiva" CHECK ("compra_estoque_item"."quantidade" > 0),
	CONSTRAINT "ck_compra_item_base_positiva" CHECK ("compra_estoque_item"."quantidade_base" > 0)
);
--> statement-breakpoint
CREATE TABLE "consumo" (
	"id" serial PRIMARY KEY NOT NULL,
	"caixa_id" integer NOT NULL,
	"idempotency_key" text NOT NULL,
	"request_fingerprint" text,
	"resultado_final_snapshot_json" text,
	"status" text DEFAULT 'concluido' NOT NULL,
	"total_bruto_centavos" integer NOT NULL,
	"desconto_centavos" integer DEFAULT 0 NOT NULL,
	"total_final_centavos" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"estornado_at" timestamp with time zone,
	CONSTRAINT "consumo_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "consumo_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"consumo_id" integer NOT NULL,
	"produto_id" integer NOT NULL,
	"apresentacao_id" integer,
	"nome_produto" text NOT NULL,
	"quantidade" integer NOT NULL,
	"preco_unitario_centavos" integer NOT NULL,
	"subtotal_centavos" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_consumo_item_quantidade_positiva" CHECK ("consumo_item"."quantidade" > 0)
);
--> statement-breakpoint
CREATE TABLE "consumo_item_ingrediente" (
	"id" serial PRIMARY KEY NOT NULL,
	"consumo_item_id" integer NOT NULL,
	"ingrediente_id" integer NOT NULL,
	"nome_ingrediente" text NOT NULL,
	"quantidade_ml" integer,
	"quantidade_unidades" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_consumo_ingrediente_quantidade_positiva" CHECK ((
    ("consumo_item_ingrediente"."quantidade_ml" IS NOT NULL AND "consumo_item_ingrediente"."quantidade_ml" > 0 AND "consumo_item_ingrediente"."quantidade_unidades" IS NULL)
    OR ("consumo_item_ingrediente"."quantidade_unidades" IS NOT NULL AND "consumo_item_ingrediente"."quantidade_unidades" > 0 AND "consumo_item_ingrediente"."quantidade_ml" IS NULL)
  ))
);
--> statement-breakpoint
CREATE TABLE "despesa" (
	"id" serial PRIMARY KEY NOT NULL,
	"descricao" text NOT NULL,
	"categoria" text NOT NULL,
	"valor_centavos" integer NOT NULL,
	"data" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_despesa_valor_positivo" CHECK ("despesa"."valor_centavos" > 0)
);
--> statement-breakpoint
CREATE TABLE "ficha_tecnica_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"produto_preparado_id" integer NOT NULL,
	"ingrediente_id" integer NOT NULL,
	"quantidade_ml" integer,
	"quantidade_unidades" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_ficha_quantidade_positiva" CHECK ((
    ("ficha_tecnica_item"."quantidade_ml" IS NOT NULL AND "ficha_tecnica_item"."quantidade_ml" > 0 AND "ficha_tecnica_item"."quantidade_unidades" IS NULL)
    OR ("ficha_tecnica_item"."quantidade_unidades" IS NOT NULL AND "ficha_tecnica_item"."quantidade_unidades" > 0 AND "ficha_tecnica_item"."quantidade_ml" IS NULL)
  ))
);
--> statement-breakpoint
CREATE TABLE "movimento_estoque" (
	"id" serial PRIMARY KEY NOT NULL,
	"produto_id" integer NOT NULL,
	"tipo_saldo" text NOT NULL,
	"quantidade_base" integer NOT NULL,
	"tipo_movimento" text NOT NULL,
	"origem_tipo" text,
	"origem_id" integer,
	"movimento_estornado_id" integer,
	"observacao" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_movimento_quantidade_nao_zero" CHECK ("movimento_estoque"."quantidade_base" <> 0)
);
--> statement-breakpoint
CREATE TABLE "produto" (
	"id" serial PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"preco" double precision NOT NULL,
	"custo_centavos" integer,
	"codigo_barras" text,
	"categoria" text DEFAULT 'outro' NOT NULL,
	"marca" text,
	"tipo_estoque" text DEFAULT 'sem_controle' NOT NULL,
	"conteudo_embalagem_ml" integer,
	"volume_dose_ml" integer,
	"estoque_minimo" integer DEFAULT 0 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "produto_codigo_barras_unique" UNIQUE("codigo_barras"),
	CONSTRAINT "ck_produto_estoque_minimo" CHECK ("produto"."estoque_minimo" >= 0)
);
--> statement-breakpoint
CREATE TABLE "produto_apresentacao" (
	"id" serial PRIMARY KEY NOT NULL,
	"produto_id" integer NOT NULL,
	"nome" text NOT NULL,
	"unidade" text NOT NULL,
	"tipo_saldo" text NOT NULL,
	"fator_base" integer NOT NULL,
	"preco_centavos" integer,
	"ativo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_apresentacao_fator_positivo" CHECK ("produto_apresentacao"."fator_base" > 0)
);
--> statement-breakpoint
CREATE TABLE "promocao" (
	"id" serial PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"tipo" text NOT NULL,
	"valor" double precision NOT NULL,
	"data_inicio" text NOT NULL,
	"data_fim" text NOT NULL,
	"hora_inicio" text,
	"hora_fim" text,
	"ativo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "promocao_produto" (
	"id" serial PRIMARY KEY NOT NULL,
	"promocao_id" integer NOT NULL,
	"produto_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rateio" (
	"id" serial PRIMARY KEY NOT NULL,
	"consumo_item_id" integer NOT NULL,
	"destino" text NOT NULL,
	"valor_centavos" integer NOT NULL,
	"comanda_id" integer,
	"comanda_lancamento_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_rateio_valor_positivo" CHECK ("rateio"."valor_centavos" > 0)
);
--> statement-breakpoint
CREATE TABLE "recebimento" (
	"id" serial PRIMARY KEY NOT NULL,
	"caixa_id" integer NOT NULL,
	"comanda_id" integer,
	"consumo_id" integer,
	"idempotency_key" text NOT NULL,
	"total_centavos" integer NOT NULL,
	"valor_recebido_dinheiro_centavos" integer,
	"troco_centavos" integer,
	"status" text DEFAULT 'confirmado' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"estornado_at" timestamp with time zone,
	CONSTRAINT "recebimento_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "recebimento_parcela" (
	"id" serial PRIMARY KEY NOT NULL,
	"recebimento_id" integer NOT NULL,
	"forma_pagamento" text NOT NULL,
	"tipo_cartao" text,
	"valor_centavos" integer NOT NULL,
	CONSTRAINT "ck_recebimento_parcela_valor_positivo" CHECK ("recebimento_parcela"."valor_centavos" > 0)
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "venda" (
	"id" serial PRIMARY KEY NOT NULL,
	"total" double precision NOT NULL,
	"desconto_valor" double precision,
	"desconto_percentual" double precision,
	"total_final" double precision,
	"forma_pagamento" text NOT NULL,
	"valor_recebido" double precision,
	"troco" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "venda_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"venda_id" integer NOT NULL,
	"produto_id" integer NOT NULL,
	"nome_produto" text NOT NULL,
	"quantidade" integer DEFAULT 1 NOT NULL,
	"preco_unitario" double precision NOT NULL,
	"subtotal" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comanda" ADD CONSTRAINT "comanda_cliente_id_cliente_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."cliente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comanda_item" ADD CONSTRAINT "comanda_item_comanda_id_comanda_id_fk" FOREIGN KEY ("comanda_id") REFERENCES "public"."comanda"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comanda_item" ADD CONSTRAINT "comanda_item_produto_id_produto_id_fk" FOREIGN KEY ("produto_id") REFERENCES "public"."produto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comanda_lancamento" ADD CONSTRAINT "comanda_lancamento_comanda_id_comanda_id_fk" FOREIGN KEY ("comanda_id") REFERENCES "public"."comanda"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comanda_lancamento" ADD CONSTRAINT "comanda_lancamento_estorna_lancamento_id_comanda_lancamento_id_fk" FOREIGN KEY ("estorna_lancamento_id") REFERENCES "public"."comanda_lancamento"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compra_estoque_item" ADD CONSTRAINT "compra_estoque_item_compra_id_compra_estoque_id_fk" FOREIGN KEY ("compra_id") REFERENCES "public"."compra_estoque"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compra_estoque_item" ADD CONSTRAINT "compra_estoque_item_produto_id_produto_id_fk" FOREIGN KEY ("produto_id") REFERENCES "public"."produto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compra_estoque_item" ADD CONSTRAINT "compra_estoque_item_apresentacao_id_produto_apresentacao_id_fk" FOREIGN KEY ("apresentacao_id") REFERENCES "public"."produto_apresentacao"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consumo" ADD CONSTRAINT "consumo_caixa_id_caixa_sessao_id_fk" FOREIGN KEY ("caixa_id") REFERENCES "public"."caixa_sessao"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consumo_item" ADD CONSTRAINT "consumo_item_consumo_id_consumo_id_fk" FOREIGN KEY ("consumo_id") REFERENCES "public"."consumo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consumo_item" ADD CONSTRAINT "consumo_item_produto_id_produto_id_fk" FOREIGN KEY ("produto_id") REFERENCES "public"."produto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consumo_item" ADD CONSTRAINT "consumo_item_apresentacao_id_produto_apresentacao_id_fk" FOREIGN KEY ("apresentacao_id") REFERENCES "public"."produto_apresentacao"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consumo_item_ingrediente" ADD CONSTRAINT "consumo_item_ingrediente_consumo_item_id_consumo_item_id_fk" FOREIGN KEY ("consumo_item_id") REFERENCES "public"."consumo_item"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consumo_item_ingrediente" ADD CONSTRAINT "consumo_item_ingrediente_ingrediente_id_produto_id_fk" FOREIGN KEY ("ingrediente_id") REFERENCES "public"."produto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ficha_tecnica_item" ADD CONSTRAINT "ficha_tecnica_item_produto_preparado_id_produto_id_fk" FOREIGN KEY ("produto_preparado_id") REFERENCES "public"."produto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ficha_tecnica_item" ADD CONSTRAINT "ficha_tecnica_item_ingrediente_id_produto_id_fk" FOREIGN KEY ("ingrediente_id") REFERENCES "public"."produto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimento_estoque" ADD CONSTRAINT "movimento_estoque_produto_id_produto_id_fk" FOREIGN KEY ("produto_id") REFERENCES "public"."produto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimento_estoque" ADD CONSTRAINT "movimento_estoque_movimento_estornado_id_movimento_estoque_id_fk" FOREIGN KEY ("movimento_estornado_id") REFERENCES "public"."movimento_estoque"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "produto_apresentacao" ADD CONSTRAINT "produto_apresentacao_produto_id_produto_id_fk" FOREIGN KEY ("produto_id") REFERENCES "public"."produto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promocao_produto" ADD CONSTRAINT "promocao_produto_promocao_id_promocao_id_fk" FOREIGN KEY ("promocao_id") REFERENCES "public"."promocao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promocao_produto" ADD CONSTRAINT "promocao_produto_produto_id_produto_id_fk" FOREIGN KEY ("produto_id") REFERENCES "public"."produto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rateio" ADD CONSTRAINT "rateio_consumo_item_id_consumo_item_id_fk" FOREIGN KEY ("consumo_item_id") REFERENCES "public"."consumo_item"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rateio" ADD CONSTRAINT "rateio_comanda_id_comanda_id_fk" FOREIGN KEY ("comanda_id") REFERENCES "public"."comanda"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rateio" ADD CONSTRAINT "rateio_comanda_lancamento_id_comanda_lancamento_id_fk" FOREIGN KEY ("comanda_lancamento_id") REFERENCES "public"."comanda_lancamento"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recebimento" ADD CONSTRAINT "recebimento_caixa_id_caixa_sessao_id_fk" FOREIGN KEY ("caixa_id") REFERENCES "public"."caixa_sessao"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recebimento" ADD CONSTRAINT "recebimento_comanda_id_comanda_id_fk" FOREIGN KEY ("comanda_id") REFERENCES "public"."comanda"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recebimento" ADD CONSTRAINT "recebimento_consumo_id_consumo_id_fk" FOREIGN KEY ("consumo_id") REFERENCES "public"."consumo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recebimento_parcela" ADD CONSTRAINT "recebimento_parcela_recebimento_id_recebimento_id_fk" FOREIGN KEY ("recebimento_id") REFERENCES "public"."recebimento"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venda_item" ADD CONSTRAINT "venda_item_venda_id_venda_id_fk" FOREIGN KEY ("venda_id") REFERENCES "public"."venda"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venda_item" ADD CONSTRAINT "venda_item_produto_id_produto_id_fk" FOREIGN KEY ("produto_id") REFERENCES "public"."produto"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_comanda_status" ON "comanda" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_comanda_created" ON "comanda" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_lancamento_comanda" ON "comanda_lancamento" USING btree ("comanda_id");--> statement-breakpoint
CREATE INDEX "idx_consumo_caixa" ON "consumo" USING btree ("caixa_id");--> statement-breakpoint
CREATE INDEX "idx_consumo_item_consumo" ON "consumo_item" USING btree ("consumo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_ficha_preparado_ingrediente" ON "ficha_tecnica_item" USING btree ("produto_preparado_id","ingrediente_id");--> statement-breakpoint
CREATE INDEX "idx_movimento_produto_saldo" ON "movimento_estoque" USING btree ("produto_id","tipo_saldo");--> statement-breakpoint
CREATE INDEX "idx_movimento_origem" ON "movimento_estoque" USING btree ("origem_tipo","origem_id");--> statement-breakpoint
CREATE INDEX "idx_produto_barcode" ON "produto" USING btree ("codigo_barras");--> statement-breakpoint
CREATE INDEX "idx_produto_ativo" ON "produto" USING btree ("ativo");--> statement-breakpoint
CREATE INDEX "idx_apresentacao_produto" ON "produto_apresentacao" USING btree ("produto_id");--> statement-breakpoint
CREATE INDEX "idx_rateio_item" ON "rateio" USING btree ("consumo_item_id");--> statement-breakpoint
CREATE INDEX "idx_recebimento_caixa" ON "recebimento" USING btree ("caixa_id");--> statement-breakpoint
CREATE INDEX "idx_venda_created" ON "venda" USING btree ("created_at");