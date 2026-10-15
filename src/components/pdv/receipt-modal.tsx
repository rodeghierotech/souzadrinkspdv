"use client";

import type { VendaAPI } from "@/hooks/use-vendas";
import { ReceiptPreviewDialog } from "@/components/shared/receipt-preview-dialog";
import { receiptFromSale } from "@/lib/receipts";

export function ReceiptModal({ open, venda, onClose }: { open: boolean; venda: VendaAPI | null; onClose: () => void }) {
  return <ReceiptPreviewDialog open={open} onOpenChange={(next) => { if (!next) onClose(); }} receipt={venda ? receiptFromSale(venda) : null} />;
}
