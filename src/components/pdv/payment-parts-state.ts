import type { ParcelaCheckout } from "@/lib/pdv-checkout";

export function textoParcelaEmEdicao(rascunhos: Record<number, string>, indice: number, valorCentavos: number) {
  return rascunhos[indice] ?? (valorCentavos / 100).toFixed(2).replace(".", ",");
}

export function recalcularParcelaFinal(totalCentavos: number, parcelas: ParcelaCheckout[], indiceAlterado: number) {
  if (parcelas.length < 2 || indiceAlterado >= parcelas.length - 1) return parcelas;
  const indiceFinal = parcelas.length - 1;
  const restante = totalCentavos - parcelas.slice(0, indiceFinal).reduce((soma, parcela) => soma + parcela.valorCentavos, 0);
  return parcelas.map((parcela, indice) => indice === indiceFinal ? { ...parcela, valorCentavos: Math.max(0, restante) } : parcela);
}

export function adicionarParcelaComRestante(totalCentavos: number, parcelas: ParcelaCheckout[]): ParcelaCheckout[] {
  const totalAtual = parcelas.reduce((soma, parcela) => soma + parcela.valorCentavos, 0);
  return [...parcelas, { formaPagamento: "pix", valorCentavos: Math.max(0, totalCentavos - totalAtual) }];
}
