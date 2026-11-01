import type { VendaAPI } from "@/hooks/use-vendas";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";

export type ReceiptKind = "venda" | "recebimento_comanda" | "abertura_caixa" | "fechamento_caixa" | "sangria_caixa";
export type ReceiptDocument = {
  kind: ReceiptKind;
  title: string;
  identifier: string;
  issuedAt: string;
  totalCentavos: number;
  items: Array<{ label: string; quantity?: number; unitValueCentavos?: number; valueCentavos: number }>;
  payments: Array<{ label: string; valueCentavos: number }>;
  details?: Array<{ label: string; value: string }>;
  note?: string;
};

const paymentLabels: Record<string, string> = { dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão", misto: "Misto" };
export function paymentLabel(value: string, tipoCartao?: string | null) {
  if (value === "cartao" && tipoCartao === "debito") return "Cartão de débito";
  if (value === "cartao" && tipoCartao === "credito") return "Cartão de crédito";
  return paymentLabels[value] ?? value;
}
export function formatReceiptMoney(valueCentavos: number) { return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valueCentavos / 100); }

export function receiptFromSale(venda: VendaAPI): ReceiptDocument {
  const kind: ReceiptKind = venda.tipo === "recebimento_comanda" ? "recebimento_comanda" : "venda";
  const payments = (venda.parcelas ?? []).map((item) => ({ label: paymentLabel(item.formaPagamento, item.tipoCartao), valueCentavos: item.valorCentavos }));
  if (!payments.length && venda.formaPagamento) payments.push({ label: paymentLabel(venda.formaPagamento), valueCentavos: Math.round((venda.totalFinal ?? venda.total) * 100) });
  return {
    kind,
    title: kind === "recebimento_comanda" ? "Recebimento de comanda" : "Venda no balcão",
    identifier: kind === "recebimento_comanda" ? (venda.clienteLabel || venda.comandaLabel || `Comanda #${venda.id}`) : `Venda #${venda.id}`,
    issuedAt: venda.createdAt || new Date().toISOString(),
    totalCentavos: Math.round((venda.totalFinal ?? venda.total) * 100),
    items: venda.itens.map((item) => ({ label: `${item.nomeProduto}${item.geloNovo === undefined || item.geloNovo === null ? "" : item.geloNovo ? " · Gelo novo" : " · Sem gelo"}`, quantity: item.quantidade, unitValueCentavos: Math.round(item.precoUnitario * 100), valueCentavos: Math.round(item.subtotal * 100) })),
    payments,
    details: [
      ...(venda.descontoValor ? [{ label: "Desconto", value: formatReceiptMoney(Math.round(venda.descontoValor * 100)) }] : []),
      ...(venda.saldoRestanteCentavos != null ? [{ label: "Saldo restante", value: formatReceiptMoney(venda.saldoRestanteCentavos) }] : []),
      ...(venda.troco != null ? [{ label: "Troco", value: formatReceiptMoney(Math.round(venda.troco * 100)) }] : []),
    ],
  };
}

export function printReceipt(receipt: ReceiptDocument) {
  const win = window.open("", "_blank", "width=420,height=760");
  if (!win) throw new Error("Permita pop-ups no navegador para imprimir o comprovante.");
  const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));
  win.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escape(receipt.title)}</title><style>body{font:13px monospace;max-width:360px;margin:auto;padding:16px}.c{text-align:center}.r{display:flex;justify-content:space-between;gap:12px;margin:5px 0}.b{font-weight:700}.d{border-top:1px dashed #555;margin:10px 0}@media print{body{padding:0}}</style></head><body><div class="c b">${BRAND_NAME}</div><div class="c">${BRAND_TAGLINE}</div><div class="d"></div><div class="r"><span>${escape(receipt.title)}</span><b>${escape(receipt.identifier)}</b></div><div>${new Date(receipt.issuedAt).toLocaleString("pt-BR")}</div><div class="d"></div>${receipt.items.map((item) => `<div class="r"><span>${item.quantity ? `${item.quantity}x ` : ""}${escape(item.label)}</span><span>${formatReceiptMoney(item.valueCentavos)}</span></div>`).join("")}<div class="d"></div>${receipt.payments.map((item) => `<div class="r"><span>${escape(item.label)}</span><span>${formatReceiptMoney(item.valueCentavos)}</span></div>`).join("")}${(receipt.details ?? []).map((item) => `<div class="r"><span>${escape(item.label)}</span><span>${escape(item.value)}</span></div>`).join("")}<div class="d"></div><div class="r b"><span>TOTAL</span><span>${formatReceiptMoney(receipt.totalCentavos)}</span></div><div class="d"></div><div class="c">Obrigado pela preferência!</div></body></html>`);
  win.document.close(); win.focus(); setTimeout(() => { win.print(); win.close(); }, 250);
}

export async function downloadReceiptPdf(receipt: ReceiptDocument) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: [80, 180] });
  let y = 8;
  const line = (left: string, right?: string, bold = false) => { if (y > 170) { doc.addPage([80, 180]); y = 8; } doc.setFont("courier", bold ? "bold" : "normal"); doc.setFontSize(8); doc.text(left, 5, y); if (right) doc.text(right, 75, y, { align: "right" }); y += 5; };
  doc.setFont("courier", "bold"); doc.setFontSize(12); doc.text(BRAND_NAME, 40, y, { align: "center" }); y += 5;
  doc.setFont("courier", "normal"); doc.setFontSize(8); doc.text(BRAND_TAGLINE, 40, y, { align: "center" }); y += 6;
  doc.setFontSize(8); doc.text(receipt.title, 40, y, { align: "center" }); y += 6;
  line(receipt.identifier); line(new Date(receipt.issuedAt).toLocaleString("pt-BR")); y += 2;
  for (const item of receipt.items) line(`${item.quantity ? `${item.quantity}x ` : ""}${item.label}`.slice(0, 38), formatReceiptMoney(item.valueCentavos));
  y += 2; for (const payment of receipt.payments) line(payment.label, formatReceiptMoney(payment.valueCentavos));
  for (const detail of receipt.details ?? []) line(detail.label, detail.value);
  y += 2; line("TOTAL", formatReceiptMoney(receipt.totalCentavos), true);
  doc.save(`comprovante-${receipt.kind}-${receipt.identifier.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pdf`);
}
