"use client";

import { useRef } from "react";
import type { VendaAPI } from "@/hooks/use-vendas";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";
import { Printer, X, Wine, CheckCircle } from "lucide-react";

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

  const handlePrint = () => {
    const content = printRef.current;
    if (!content) return;

    const printWindow = window.open("", "_blank", "width=400,height=700");
    if (!printWindow) return;

    printWindow.document.write(`
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Comprovante - Santa Adega #${venda.id}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Courier New', Courier, monospace;
      font-size: 13px;
      color: #000;
      background: #fff;
      padding: 16px;
      max-width: 380px;
      margin: 0 auto;
    }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .divider { border-top: 1px dashed #000; margin: 8px 0; }
    .divider-solid { border-top: 2px solid #000; margin: 8px 0; }
    .row { display: flex; justify-content: space-between; margin: 3px 0; }
    .row-item { display: flex; justify-content: space-between; margin: 4px 0; }
    .indent { padding-left: 12px; }
    .total { font-size: 15px; font-weight: bold; }
    .title { font-size: 18px; font-weight: bold; letter-spacing: 1px; }
    .subtitle { font-size: 11px; color: #555; }
    .footer { font-size: 11px; color: #555; margin-top: 4px; }
    .troco { font-size: 14px; font-weight: bold; }
    @media print {
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="center">
    <div class="title">SANTA ADEGA</div>
    <div class="subtitle">Bebidas & Conveniência</div>
  </div>
  <div class="divider"></div>
  <div class="row">
    <span>Venda Nº:</span>
    <span class="bold">#${venda.id.toString().padStart(5, "0")}</span>
  </div>
  <div class="row">
    <span>Data/Hora:</span>
    <span>${venda.createdAt ? new Date(venda.createdAt).toLocaleString("pt-BR") : new Date().toLocaleString("pt-BR")}</span>
  </div>
  <div class="divider-solid"></div>
  <div class="bold" style="margin-bottom:4px">ITENS</div>
  ${venda.itens
    .map(
      (item) => `
  <div class="row-item">
    <span>${item.nomeProduto}</span>
    <span>${formatCurrency(item.subtotal)}</span>
  </div>
  <div class="indent subtitle">${item.quantidade}x ${formatCurrency(item.precoUnitario)}</div>
  `
    )
    .join("")}
  <div class="divider-solid"></div>
  <div class="row total">
    <span>TOTAL</span>
    <span>${formatCurrency(venda.total)}</span>
  </div>
  <div class="divider"></div>
  <div class="row">
    <span>Pagamento:</span>
    <span class="bold">${FORMA_LABEL[venda.formaPagamento] ?? venda.formaPagamento}</span>
  </div>
  ${
    venda.valorRecebido != null
      ? `
  <div class="row">
    <span>Valor recebido:</span>
    <span>${formatCurrency(venda.valorRecebido)}</span>
  </div>
  <div class="row troco">
    <span>TROCO:</span>
    <span>${formatCurrency(venda.troco ?? 0)}</span>
  </div>`
      : ""
  }
  <div class="divider-solid"></div>
  <div class="center footer">
    <div>Obrigado pela preferência! 🍺</div>
    <div>Volte sempre!</div>
  </div>
</body>
</html>`);

    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm p-0 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-gold/5">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-success" />
            <span className="text-text-primary font-semibold text-sm">
              Venda Finalizada!
            </span>
          </div>
          <button
            onClick={onClose}
            className="text-text-muted hover:text-text-primary transition-colors"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Receipt body */}
        <div
          ref={printRef}
          className="bg-white text-gray-900 font-mono text-sm px-5 py-4 max-h-[70vh] overflow-y-auto"
          style={{ fontFamily: "'Courier New', Courier, monospace" }}
        >
          {/* Company header */}
          <div className="text-center mb-3">
            <div className="flex items-center justify-center gap-1.5 mb-0.5">
              <Wine className="w-4 h-4" />
              <span className="text-lg font-bold tracking-widest uppercase">
                Santa Adega
              </span>
              <Wine className="w-4 h-4" />
            </div>
            <div className="text-xs text-gray-500">Bebidas &amp; Conveniência</div>
          </div>

          <div className="border-t border-dashed border-gray-400 my-2" />

          {/* Venda metadata */}
          <div className="flex justify-between text-xs text-gray-600 mb-1">
            <span>
              Venda #{venda.id.toString().padStart(5, "0")}
            </span>
            <span>
              {venda.createdAt
                ? new Date(venda.createdAt).toLocaleString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : new Date().toLocaleString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
            </span>
          </div>

          <div className="border-t-2 border-gray-800 my-2" />

          {/* Items */}
          <div className="text-xs font-bold mb-1 uppercase tracking-wide">
            Itens
          </div>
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

          {/* Total */}
          <div className="flex justify-between font-bold text-base">
            <span>TOTAL</span>
            <span>{formatCurrency(venda.total)}</span>
          </div>

          <div className="border-t border-dashed border-gray-400 my-2" />

          {/* Pagamento */}
          <div className="space-y-0.5 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Pagamento:</span>
              <span className="font-semibold">
                {FORMA_LABEL[venda.formaPagamento] ?? venda.formaPagamento}
              </span>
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
          </div>

          <div className="border-t-2 border-gray-800 my-2" />

          {/* Footer */}
          <div className="text-center text-xs text-gray-500 mt-1 space-y-0.5">
            <div>🍺 Obrigado pela preferência!</div>
            <div>Volte sempre — Santa Adega</div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2 p-3 border-t border-border">
          <Button
            variant="outline"
            className="flex-1 gap-1.5"
            onClick={handlePrint}
          >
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
