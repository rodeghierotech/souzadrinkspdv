import assert from "node:assert/strict";
import test from "node:test";
import { createTestDb } from "../test/create-test-db";

test("preserva catalogo e inicia o novo estoque zerado", () => {
  const fixture = createTestDb({
    beforeIntegratedMigration(sqlite) {
      sqlite.prepare("INSERT INTO produto (id, nome, preco) VALUES (1, ?, 12.5)").run("Cerveja Pilsen 600ml");
      sqlite.prepare("INSERT INTO venda (id, total, total_final, forma_pagamento) VALUES (1, 12.5, 12.5, 'pix')").run();
    },
  });

  try {
    const produtoMigrado = fixture.sqlite.prepare("SELECT nome FROM produto WHERE id = 1").get() as { nome: string };
    const movimentosDoProduto = fixture.sqlite.prepare("SELECT * FROM movimento_estoque WHERE produto_id = 1").all();
    const vendaPreservada = fixture.sqlite.prepare("SELECT total_final FROM venda WHERE id = 1").get() as { total_final: number };
    assert.equal(produtoMigrado.nome, "Cerveja Pilsen 600ml");
    assert.equal(movimentosDoProduto.length, 0);
    assert.equal(vendaPreservada.total_final, 12.5);
  } finally {
    fixture.close();
  }
});

test("converte comandas abertas em saldo legado sem movimento de estoque", () => {
  const fixture = createTestDb({
    beforeIntegratedMigration(sqlite) {
      sqlite.prepare("INSERT INTO produto (id, nome, preco) VALUES (1, 'Cerveja Pilsen 600ml', 12.5)").run();
      sqlite.prepare("INSERT INTO comanda (id, identificador, status, total) VALUES (1, 'Mesa 4', 'aberta', 25.9)").run();
      sqlite.prepare("INSERT INTO comanda_item (comanda_id, produto_id, quantidade, preco_unitario, subtotal) VALUES (1, 1, 2, 12.95, 25.9)").run();
      sqlite.prepare("INSERT INTO comanda (id, identificador, status, total) VALUES (2, 'Mesa 5', 'fechada', 10.0)").run();
      sqlite.prepare("INSERT INTO comanda (id, identificador, status, total) VALUES (3, 'Mesa 6', 'aberta', 0)").run();
    },
  });

  try {
    const comandaMigrada = fixture.sqlite.prepare("SELECT cliente_id FROM comanda WHERE id = 1").get() as { cliente_id: number };
    const saldoComandaCentavos = fixture.sqlite.prepare("SELECT valor_centavos FROM comanda_lancamento WHERE comanda_id = 1 AND tipo = 'debito' AND origem_tipo = 'saldo_legado'").get() as { valor_centavos: number };
    const movimentosDaComanda = fixture.sqlite.prepare("SELECT * FROM movimento_estoque").all();
    const cliente = fixture.sqlite.prepare("SELECT nome FROM cliente WHERE id = ?").get(comandaMigrada.cliente_id) as { nome: string };
    const comandaFechada = fixture.sqlite.prepare("SELECT cliente_id FROM comanda WHERE id = 2").get() as { cliente_id: number | null };
    const comandaAbertaVazia = fixture.sqlite.prepare("SELECT cliente_id FROM comanda WHERE id = 3").get() as { cliente_id: number | null };
    const lancamentosVazios = fixture.sqlite.prepare("SELECT id FROM comanda_lancamento WHERE comanda_id = 3").all();
    assert.equal(cliente.nome, "Mesa 4");
    assert.equal(saldoComandaCentavos.valor_centavos, 2590);
    assert.equal(movimentosDaComanda.length, 0);
    assert.equal(comandaFechada.cliente_id, null);
    assert.equal(comandaAbertaVazia.cliente_id, 3);
    assert.equal(lancamentosVazios.length, 0);
  } finally {
    fixture.close();
  }
});
