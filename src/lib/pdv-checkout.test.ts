import { describe, expect, it } from "vitest";
import { alocarPartesNosItens, criarDivisaoIgual, escaparHtml, rotuloPrecoApresentacao, rotuloPublicoComprovante, validarDivisao, validarParcelas, type ParteCheckout } from "./pdv-checkout";
import { prepararTentativaVenda } from "./sales-request";

const imediato = (id: string, valorCentavos: number): ParteCheckout => ({ id, valorCentavos, destino: { tipo: "imediato", label: "Pagamento" } });

describe("checkout dividido", () => {
  it("divide centavos igualmente deixando o resto na última parte", () => expect(criarDivisaoIgual(1001, 3)).toEqual([333, 333, 335]));
  it("recusa edição manual cuja soma difere do total", () => expect(() => validarDivisao(1000, [imediato("a", 499), imediato("b", 500)])).toThrow());
  it("aloca partes nos itens preservando todos os totais", () => {
    expect(alocarPartesNosItens([600, 401], [imediato("a", 501), imediato("b", 500)])).toEqual([
      [{ parteId: "a", valorCentavos: 501 }, { parteId: "b", valorCentavos: 99 }],
      [{ parteId: "b", valorCentavos: 401 }],
    ]);
  });
  it("calcula troco sem creditar o valor entregue", () => expect(validarParcelas(1000, [{ formaPagamento: "dinheiro", valorCentavos: 400 }, { formaPagamento: "pix", valorCentavos: 600 }], 500)).toEqual({ dinheiroCentavos: 400, trocoCentavos: 100 }));
  it("recusa parcelas com soma errada e dinheiro insuficiente", () => {
    expect(() => validarParcelas(1000, [{ formaPagamento: "pix", valorCentavos: 999 }])).toThrow();
    expect(() => validarParcelas(1000, [{ formaPagamento: "dinheiro", valorCentavos: 1000 }], 999)).toThrow();
  });
  it("mantém a identidade no timeout e no retry 409, mas troca quando o checkout muda", () => {
    const rascunho = { itens: [{ produtoId: 1, quantidade: 1 }], parcelas: [{ formaPagamento: "pix", valorCentavos: 1000 }] };
    const tentativa = prepararTentativaVenda(rascunho, null, () => "chave-1");
    expect(prepararTentativaVenda(rascunho, tentativa, () => "outra")).toBe(tentativa);
    expect({ ...tentativa.variaveis, confirmacoes: [{ tipo: "abrir_embalagem", produtoId: 1, quantidadeEmbalagens: 1 }] }).toMatchObject({ idempotencyKey: "chave-1" });
    expect(prepararTentativaVenda({ ...rascunho, parcelas: [{ formaPagamento: "pix", valorCentavos: 999 }] }, tentativa, () => "chave-2").variaveis.idempotencyKey).toBe("chave-2");
  });
  it("mostra override e fallback antes de escolher a apresentação", () => {
    expect(rotuloPrecoApresentacao("Caixa", 9000, 10)).toContain("90,00");
    expect(rotuloPrecoApresentacao("Dose", null, 10)).toContain("padrão");
  });
  it("gera rótulo público de comprovante sem IDs internos", () => {
    const rotulo = rotuloPublicoComprovante("2026-10-02T15:00:00Z");
    expect(rotulo).toContain("Venda realizada"); expect(rotulo).not.toMatch(/#|idempot/i);
  });
  it("escapa todo metacaractere HTML usado na impressão", () => {
    expect(escaparHtml(`<script data-x="'">& texto</script>`)).toBe("&lt;script data-x=&quot;&#39;&quot;&gt;&amp; texto&lt;/script&gt;");
  });
});
