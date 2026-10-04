"use client";

import { useRef } from "react";
import type { VendaAPI } from "@/hooks/use-vendas";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Printer, X, Wine, CheckCircle } from "lucide-react";
import { escaparHtml, rotuloPublicoComprovante } from "@/lib/pdv-checkout";

interface ReceiptModalProps {
  open: boolean;
  venda: VendaAPI | null;
  onClose: () => void;
}

const FORMA_LABEL: Record<string, string> = {
  dinheiro: "💵 Dinheiro",
  cartao: "💳 Cartão",
  pix: "📱 Pix",
};

export function ReceiptModal({ open, venda, onClose }: ReceiptModalProps) {
  const printRef = useRef<HTMLDivElement>(null);

  if (!venda) return null;
  const rotuloPublico = rotuloPublicoComprovante(venda.createdAt);

  const temDesconto =
    (venda.descontoValor != null && venda.descontoValor > 0) ||
    (venda.descontoPercentual != null && venda.descontoPercentual > 0);

  const valorDesconto = venda.descontoValor
    ? venda.descontoValor
    : venda.descontoPercentual != null && venda.descontoPercentual > 0
    ? Math.round((venda.total * venda.descontoPercentual) / 100 * 100) / 100
    : 0;

  const descontoLabel = venda.descontoPercentual
    ? `${venda.descontoPercentual}% off`
    : venda.descontoValor
    ? `R$ ${formatCurrency(venda.descontoValor)} off`
    : "";

  const handlePrint = () => {
    const printWindow = window.open("", "_blank", "width=420,height=750");
    if (!printWindow) return;
    const h = (valor: unknown) => escaparHtml(String(valor));

    printWindow.document.write(`
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8"/>
  <title>Comprovante Santa Adega</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'Courier New',Courier,monospace;font-size:13px;color:#000;background:#fff;padding:16px;max-width:380px;margin:0 auto}
    .center{text-align:center}
    .bold{font-weight:bold}
    .divider{border-top:1px dashed #000;margin:7px 0}
    .divider-solid{border-top:2px solid #000;margin:7px 0}
    .row{display:flex;justify-content:space-between;margin:3px 0}
    .indent{padding-left:12px;color:#555;font-size:11px}
    .title{font-size:18px;font-weight:bold;letter-spacing:1px}
    .subtitle{font-size:11px;color:#555}
    .total{font-size:15px;font-weight:bold}
    .total-final{font-size:17px;font-weight:bold}
    .desconto{color:#c00}
    .troco{font-size:14px;font-weight:bold}
    .footer{font-size:11px;color:#555;margin-top:4px}
    @media print{body{padding:0}}
  </style>
</head>
<body>
  <div class="center">
    <div class="title">SANTA ADEGA</div>
    <div class="subtitle">Bebidas &amp; Conveniência</div>
  </div>
  <div class="divider"></div>
  <div class="row"><span>Comprovante:</span><span class="bold">Venda balcão</span></div>
  <div class="row"><span>Data/Hora:</span><span>${h(venda.createdAt ? new Date(venda.createdAt).toLocaleString("pt-BR") : new Date().toLocaleString("pt-BR"))}</span></div>
  <div class="divider-solid"></div>
  <div class="bold" style="margin-bottom:4px">ITENS</div>
  ${venda.itens.map((item) => `
  <div class="row"><span>${h(item.nomeProduto)}</span><span>${h(formatCurrency(item.subtotal))}</span></div>
  <div class="indent">${h(item.quantidade)}x ${h(formatCurrency(item.precoUnitario))}</div>
  `).join("")}
  <div class="divider-solid"></div>
  <div class="row"><span>Subtotal</span><span>${h(formatCurrency(venda.total))}</span></div>
  ${temDesconto ? `
  <div class="row desconto"><span>Desconto (${h(descontoLabel)})</span><span>-${h(formatCurrency(valorDesconto))}</span></div>
  <div class="divider"></div>
  <div class="row total-final"><span>TOTAL FINAL</span><span>${h(formatCurrency(venda.totalFinal ?? venda.total))}</span></div>
  ` : `
  <div class="row total"><span>TOTAL</span><span>${h(formatCurrency(venda.total))}</span></div>
  `}
  <div class="divider"></div>
  <div class="row"><span>Pagamento:</span><span class="bold">${h(venda.formaPagamento ? (FORMA_LABEL[venda.formaPagamento] ?? venda.formaPagamento) : "Anotado em comanda")}</span></div>
  ${(venda.parcelas ?? []).map((p) => `<div class="row indent"><span>${h(FORMA_LABEL[p.formaPagamento] ?? p.formaPagamento)}</span><span>${h(formatCurrency(p.valorCentavos / 100))}</span></div>`).join("")}
  ${(venda.destinos ?? []).map((p) => `<div class="row"><span>${h(p.tipo === "imediato" ? "Pago agora" : p.label)}</span><span>${h(formatCurrency(p.valorCentavos / 100))}</span></div>${p.tipo === "comanda" ? `<div class="row indent"><span>Saldo restante</span><span>${h(formatCurrency((p.saldoRestanteCentavos ?? 0) / 100))}</span></div>` : ""}`).join("")}
  ${venda.valorRecebido != null ? `
  <div class="row"><span>Valor recebido:</span><span>${h(formatCurrency(venda.valorRecebido))}</span></div>
  <div class="row troco"><span>TROCO:</span><span>${h(formatCurrency(venda.troco ?? 0))}</span></div>` : ""}
  <div class="divider-solid"></div>
  <div class="center footer">
    <div>Obrigado pela preferência! 🍺</div>
    <div>Volte sempre!</div>
  </div>
</body>
</html>`);

    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 250);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm p-0 overflow-hidden">
        <DialogTitle className="sr-only">Comprovante · {rotuloPublico}</DialogTitle>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-gold/5">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-success" />
            <span className="text-text-primary font-semibold text-sm">Venda Finalizada!</span>
          </div>
          <button onClick={onClose} className="text-text-muted hover:text-text-primary transition-colors" aria-label="Fechar">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Comprovante */}
        <div
          ref={printRef}
          className="bg-white text-gray-900 font-mono text-sm px-5 py-4 max-h-[70vh] overflow-y-auto"
          style={{ fontFamily: "'Courier New', Courier, monospace" }}
        >
          {/* Cabeçalho */}
          <div className="text-center mb-3">
            <div className="flex items-center justify-center gap-1.5 mb-0.5">
              <Wine className="w-4 h-4" />
              <span className="text-lg font-bold tracking-widest uppercase">Santa Adega</span>
              <Wine className="w-4 h-4" />
            </div>
            <div className="text-xs text-gray-500">Bebidas &amp; Conveniência</div>
          </div>

          <div className="border-t border-dashed border-gray-400 my-2" />

          {/* Meta */}
          <div className="flex justify-between text-xs text-gray-600 mb-1">
            <span>Venda balcão</span>
            <span>
              {venda.createdAt
                ? new Date(venda.createdAt).toLocaleString("pt-BR", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" })
                : new Date().toLocaleString("pt-BR", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" })}
            </span>
          </div>

          <div className="border-t-2 border-gray-800 my-2" />

          {/* Itens */}
          <div className="text-xs font-bold mb-1 uppercase tracking-wide">Itens</div>
          <div className="space-y-1.5">
            {venda.itens.map((item) => (
              <div key={item.id}>
                <div className="flex justify-between font-medium">
                  <span className="flex-1 truncate mr-2">{item.nomeProduto}</span>
                  <span className="shrink-0">{formatCurrency(item.subtotal)}</span>
                </div>
                <div className="text-xs text-gray-500 pl-2">
                  {item.quantidade}x {formatCurrency(item.precoUnitario)}
                </div>
              </div>
            ))}
          </div>

          <div className="border-t-2 border-gray-800 my-2" />

          {/* Totais */}
          <div className="space-y-0.5">
            {/* Subtotal — mostrar sempre */}
            <div className="flex justify-between text-sm text-gray-600">
              <span>Subtotal</span>
              <span className="font-mono">{formatCurrency(venda.total)}</span>
            </div>

            {/* Desconto — só se existir */}
            {temDesconto && (
              <div className="flex justify-between text-sm text-red-600">
                <span>
                  Desconto
                  <span className="text-xs ml-1 opacity-70">({descontoLabel})</span>
                </span>
                <span className="font-mono">-{formatCurrency(valorDesconto)}</span>
              </div>
            )}

            {/* Linha separadora só quando tem desconto */}
            {temDesconto && <div className="border-t border-dashed border-gray-300 my-1" />}

            {/* Total final */}
            <div className="flex justify-between font-bold text-base">
              <span>{temDesconto ? "TOTAL FINAL" : "TOTAL"}</span>
              <span>{formatCurrency(venda.totalFinal ?? venda.total)}</span>
            </div>
          </div>

          <div className="border-t border-dashed border-gray-400 my-2" />

          {/* Pagamento */}
          <div className="space-y-0.5 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Pagamento:</span>
              <span className="font-semibold">{venda.formaPagamento ? (FORMA_LABEL[venda.formaPagamento] ?? venda.formaPagamento) : "Anotado em comanda"}</span>
            </div>
            {venda.valorRecebido != null && (
              <>
                <div className="flex justify-between">
                  <span className="text-gray-600">Valor recebido:</span>
                  <span>{formatCurrency(venda.valorRecebido)}</span>
                </div>
                <div className="flex justify-between font-bold text-base">
                  <span>TROCO:</span>
                  <span>{formatCurrency(venda.troco ?? 0)}</span>
                </div>
              </>
            )}
            {(venda.parcelas ?? []).map((parcela, indice) => <div key={indice} className="flex justify-between text-xs pl-2"><span className="text-gray-500">{FORMA_LABEL[parcela.formaPagamento] ?? parcela.formaPagamento}</span><span>{formatCurrency(parcela.valorCentavos / 100)}</span></div>)}
          </div>

          {(venda.destinos?.length ?? 0) > 0 && <><div className="border-t border-dashed border-gray-400 my-2" /><div className="text-xs font-bold mb-1 uppercase tracking-wide">Divisão por clientes</div>{venda.destinos!.map((parte, indice) => <div key={indice} className="py-0.5"><div className="flex justify-between text-xs"><span>{parte.tipo === "imediato" ? "Pago agora" : parte.label}</span><span>{formatCurrency(parte.valorCentavos / 100)}</span></div>{parte.tipo === "comanda" && <div className="flex justify-between text-[11px] text-gray-500 pl-2"><span>Saldo restante</span><span>{formatCurrency((parte.saldoRestanteCentavos ?? 0) / 100)}</span></div>}</div>)}</>}

          <div className="border-t-2 border-gray-800 my-2" />

          <div className="text-center text-xs text-gray-500 space-y-0.5">
            <div>🍺 Obrigado pela preferência!</div>
            <div>Volte sempre — Santa Adega</div>
          </div>
        </div>

        {/* Ações */}
        <div className="flex gap-2 p-3 border-t border-border">
          <Button variant="outline" className="flex-1 gap-1.5" onClick={handlePrint}>
            <Printer className="w-3.5 h-3.5" />
            Imprimir
          </Button>
          <Button className="flex-1 gap-1.5" onClick={onClose}>
            <CheckCircle className="w-3.5 h-3.5" />
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
