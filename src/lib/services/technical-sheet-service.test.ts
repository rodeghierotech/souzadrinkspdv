import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { createTestDb } from "../../test/create-test-db";
import { fichaTecnicaItem, produto } from "../../db/schema";
import { salvarFichaTecnica } from "./technical-sheet-service";

test("ficha valida ingrediente dentro da mesma transação e rollback preserva estado", () => {
  const f = createTestDb();
  try {
    const [drink] = f.db.insert(produto).values({ nome: "Drink", preco: 20, tipoEstoque: "preparado" }).returning().all();
    const [vodka] = f.db.insert(produto).values({ nome: "Vodka", preco: 80, tipoEstoque: "liquido", conteudoEmbalagemMl: 1000 }).returning().all();
    assert.throws(() => f.db.transaction((tx) => {
      tx.update(produto).set({ tipoEstoque: "unidade" }).where(eq(produto.id, vodka.id)).run();
      salvarFichaTecnica(drink.id, [{ ingredienteId: vodka.id, quantidadeMl: 50 }], tx);
    }), /líquido/i);
    assert.equal(f.db.select().from(produto).where(eq(produto.id, vodka.id)).all()[0].tipoEstoque, "liquido");
    assert.equal(f.db.select().from(fichaTecnicaItem).all().length, 0);
  } finally { f.close(); }
});
