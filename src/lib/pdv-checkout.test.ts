import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { alocarPartesNosItens, criarDivisaoIgual, escaparHtml, rotuloPrecoApresentacao, rotuloPublicoComprovante, somarQuantidadesPorProduto, validarDivisao, validarParcelas, type ParteCheckout } from "./pdv-checkout";
import { prepararTentativaVenda } from "./sales-request";

const imediato = (id: string, valorCentavos: number): ParteCheckout => ({ id, valorCentavos, destino: { tipo: "imediato", label: "Pagamento" } });

describe("checkout dividido", () => {
  it("divide centavos igualmente deixando o resto na última parte", () => assert.deepEqual(criarDivisaoIgual(1001, 3), [333, 333, 335]));
  it("recusa edição manual cuja soma difere do total", () => assert.throws(() => validarDivisao(1000, [imediato("a", 499), imediato("b", 500)])));
  it("aloca partes nos itens preservando todos os totais", () => {
    assert.deepEqual(alocarPartesNosItens([600, 401], [imediato("a", 501), imediato("b", 500)]), [
      [{ parteId: "a", valorCentavos: 501 }, { parteId: "b", valorCentavos: 99 }],
      [{ parteId: "b", valorCentavos: 401 }],
    ]);
  });
  it("calcula troco sem creditar o valor entregue", () => assert.deepEqual(validarParcelas(1000, [{ formaPagamento: "dinheiro", valorCentavos: 400 }, { formaPagamento: "pix", valorCentavos: 600 }], 500), { dinheiroCentavos: 400, trocoCentavos: 100 }));
  it("recusa parcelas com soma errada e dinheiro insuficiente", () => {
    assert.throws(() => validarParcelas(1000, [{ formaPagamento: "pix", valorCentavos: 999 }]));
    assert.throws(() => validarParcelas(1000, [{ formaPagamento: "dinheiro", valorCentavos: 1000 }], 999));
  });
  it("exige modalidade quando a parcela é de cartão", () => {
    assert.throws(() => validarParcelas(1000, [{ formaPagamento: "cartao", valorCentavos: 1000 }]), /débito ou crédito/);
    assert.deepEqual(validarParcelas(1000, [{ formaPagamento: "cartao", tipoCartao: "debito", valorCentavos: 1000 }]), { dinheiroCentavos: 0, trocoCentavos: 0 });
  });
  it("mantém a identidade no timeout e no retry 409, mas troca quando o checkout muda", () => {
    const rascunho = { itens: [{ produtoId: 1, quantidade: 1 }], parcelas: [{ formaPagamento: "pix", valorCentavos: 1000 }] };
    const tentativa = prepararTentativaVenda(rascunho, null, () => "chave-1");
    assert.equal(prepararTentativaVenda(rascunho, tentativa, () => "outra"), tentativa);
    assert.equal(({ ...tentativa.variaveis, confirmacoes: [{ tipo: "abrir_embalagem", produtoId: 1, quantidadeEmbalagens: 1 }] }).idempotencyKey, "chave-1");
    assert.equal(prepararTentativaVenda({ ...rascunho, parcelas: [{ formaPagamento: "pix", valorCentavos: 999 }] }, tentativa, () => "chave-2").variaveis.idempotencyKey, "chave-2");
  });
  it("mostra override e fallback antes de escolher a apresentação", () => {
    assert.ok(rotuloPrecoApresentacao("Caixa", 9000, 10).includes("90,00"));
    assert.ok(rotuloPrecoApresentacao("Dose", null, 10).includes("padrão"));
  });
  it("gera rótulo público de comprovante sem IDs internos", () => {
    const rotulo = rotuloPublicoComprovante("2026-10-02T15:00:00Z");
    assert.ok(rotulo.includes("Venda realizada")); assert.doesNotMatch(rotulo, /#|idempot/i);
  });
  it("soma linhas e apresentações diferentes do mesmo produto para o badge", () => {
    assert.deepEqual(somarQuantidadesPorProduto([
      { produtoId: 1, quantidade: 2 },
      { produtoId: 1, quantidade: 3 },
      { produtoId: 2, quantidade: 4 },
    ]), { 1: 5, 2: 4 });
  });
  it("escapa todo metacaractere HTML usado na impressão", () => {
    assert.equal(escaparHtml(`<script data-x="'">& texto</script>`), "&lt;script data-x=&quot;&#39;&quot;&gt;&amp; texto&lt;/script&gt;");
  });
});
