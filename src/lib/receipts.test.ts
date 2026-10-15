import assert from "node:assert/strict";
import test from "node:test";
import { receiptFromSale } from "./receipts";

test("adapta venda com parcelas e divisão para o comprovante unificado", () => {
  const receipt = receiptFromSale({
    id: 7, total: 20, totalFinal: 18, descontoValor: 2, descontoPercentual: null,
    formaPagamento: "misto", valorRecebido: null, troco: null, createdAt: "2026-10-04T12:00:00.000Z",
    itens: [{ id: 1, vendaId: 7, produtoId: 1, nomeProduto: "Cerveja", quantidade: 2, precoUnitario: 10, subtotal: 20 }],
    parcelas: [{ formaPagamento: "pix", valorCentavos: 1000 }, { formaPagamento: "cartao", tipoCartao: "credito", valorCentavos: 800 }],
    destinos: [],
  });
  assert.equal(receipt.kind, "venda");
  assert.equal(receipt.totalCentavos, 1800);
  assert.deepEqual(receipt.payments.map((item) => item.valueCentavos), [1000, 800]);
  assert.equal(receipt.payments[1].label, "Cartão de crédito");
});
