"use client";

import { useState } from "react";
import { Download, Printer, ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { downloadReceiptPdf, formatReceiptMoney, printReceipt, type ReceiptDocument } from "@/lib/receipts";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";

export function ReceiptPreviewDialog({ open, onOpenChange, receipt }: { open: boolean; onOpenChange: (open: boolean) => void; receipt: ReceiptDocument | null }) {
  const [downloading, setDownloading] = useState(false);
  if (!receipt) return null;
  async function download() { if (!receipt) return; try { setDownloading(true); await downloadReceiptPdf(receipt); } catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao baixar comprovante"); } finally { setDownloading(false); } }
  function print() { if (!receipt) return; try { printReceipt(receipt); } catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao imprimir comprovante"); } }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-sm p-0 overflow-hidden"><DialogHeader className="px-5 pt-5"><DialogTitle className="flex items-center gap-2"><ReceiptText className="w-4 h-4 text-gold" />{receipt.title}</DialogTitle><DialogDescription>Confira o comprovante antes de imprimir ou baixar.</DialogDescription></DialogHeader><div className="mx-4 max-h-[60vh] overflow-y-auto bg-white text-gray-900 rounded-lg p-5 font-mono text-xs"><div className="text-center font-bold text-base tracking-widest">{BRAND_NAME}</div><div className="text-center text-gray-500">{BRAND_TAGLINE}</div><div className="border-t border-dashed border-gray-400 my-3"/><div className="flex justify-between gap-3"><span>{receipt.identifier}</span><span>{new Date(receipt.issuedAt).toLocaleString("pt-BR")}</span></div><div className="border-t border-gray-800 my-3"/>{receipt.items.map((item, index) => <div key={`${item.label}-${index}`} className="flex justify-between gap-2 py-1"><span>{item.quantity ? `${item.quantity}x ` : ""}{item.label}</span><span>{formatReceiptMoney(item.valueCentavos)}</span></div>)}{receipt.items.length > 0 && <div className="border-t border-dashed border-gray-400 my-3"/>}{receipt.payments.map((item, index) => <div key={`${item.label}-${index}`} className="flex justify-between py-1"><span>{item.label}</span><span>{formatReceiptMoney(item.valueCentavos)}</span></div>)}{(receipt.details ?? []).map((item) => <div key={item.label} className="flex justify-between py-1"><span>{item.label}</span><span>{item.value}</span></div>)}<div className="border-t-2 border-gray-900 my-3"/><div className="flex justify-between font-bold text-base"><span>TOTAL</span><span>{formatReceiptMoney(receipt.totalCentavos)}</span></div>{receipt.note && <p className="mt-3 text-gray-600">{receipt.note}</p>}</div><DialogFooter className="p-4 pt-2 sm:justify-stretch"><Button variant="outline" className="flex-1" onClick={print}><Printer className="w-4 h-4"/>Imprimir</Button><Button className="flex-1" onClick={() => void download()} disabled={downloading}><Download className="w-4 h-4"/>{downloading ? "Gerando..." : "Baixar PDF"}</Button></DialogFooter></DialogContent></Dialog>;
}
