import assert from "node:assert/strict";
import test from "node:test";
import { createTestDb } from "../../test/create-test-db";
import { fichaTecnicaItem, produto } from "../../db/schema";
import { validarMudancaTipoEstoque } from "./product-stock-integrity";

test("ingrediente usado em ficha não muda para modo incompatível", () => {
  const f = createTestDb();
  try {
    const [preparado] = f.db.insert(produto).values({ nome: "Drink", preco: 20, tipoEstoque: "preparado" }).returning().all();
    const [ingrediente] = f.db.insert(produto).values({ nome: "Vodka", preco: 80, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000 }).returning().all();
    f.db.insert(fichaTecnicaItem).values({ produtoPreparadoId: preparado.id, ingredienteId: ingrediente.id, quantidadeMl: 50 }).run();
    assert.throws(() => f.db.transaction((tx) => validarMudancaTipoEstoque(ingrediente.id, "unidade", tx)), /ingrediente|ficha/i);
    assert.throws(() => f.db.transaction((tx) => validarMudancaTipoEstoque(preparado.id, "sem_controle", tx)), /ficha/i);
    assert.doesNotThrow(() => f.db.transaction((tx) => validarMudancaTipoEstoque(ingrediente.id, "liquido", tx)));
  } finally { f.close(); }
});
