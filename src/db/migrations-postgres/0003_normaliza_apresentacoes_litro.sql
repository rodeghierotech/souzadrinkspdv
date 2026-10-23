-- Litro sempre é convertido para mililitros no saldo de volume aberto.
-- Corrige apresentações criadas pelos seeds antigos sem alterar outras unidades.
UPDATE "produto_apresentacao"
SET "tipo_saldo" = 'volume_aberto_ml',
    "fator_base" = 1000
WHERE "unidade" = 'litro'
  AND ("tipo_saldo" <> 'volume_aberto_ml' OR "fator_base" <> 1000);
