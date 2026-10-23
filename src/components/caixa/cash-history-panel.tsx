"use client";

import { useMemo, useState } from "react";
import { History, Printer, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ReceiptPreviewDialog } from "@/components/shared/receipt-preview-dialog";
import { paymentLabel, receiptFromSale, type ReceiptDocument } from "@/lib/receipts";
import { formatarCentavos } from "@/hooks/use-caixa";
import { useVendas, type VendaAPI } from "@/hooks/use-vendas";

function receiptFromHistory(item: VendaAPI): ReceiptDocument {
  if (item.tipo === "abertura_caixa") return { kind: "abertura_caixa", title: "Abertura de caixa", identifier: `Caixa #${item.id}`, issuedAt: item.createdAt || new Date().toISOString(), totalCentavos: item.totalCentavos ?? Math.round(item.total * 100), items: [{ label: "Fundo inicial", valueCentavos: item.totalCentavos ?? Math.round(item.total * 100) }], payments: [] };
  if (item.tipo === "sangria_caixa") return { kind: "sangria_caixa", title: "Sangria de caixa", identifier: `Sangria #${item.id}`, issuedAt: item.createdAt || new Date().toISOString(), totalCentavos: item.totalCentavos ?? Math.round(item.total * 100), items: [{ label: "Valor retirado", valueCentavos: item.totalCentavos ?? Math.round(item.total * 100) }], payments: [], details: item.detalhes, note: "Sangria não altera vendas nem o resultado financeiro." };
  if (item.tipo === "fechamento_caixa") return { kind: "fechamento_caixa", title: "Fechamento de caixa", identifier: `Caixa #${item.id}`, issuedAt: item.createdAt || new Date().toISOString(), totalCentavos: item.totalCentavos ?? Math.round(item.total * 100), items: [], payments: (item.parcelas ?? []).map((parcel) => ({ label: paymentLabel(parcel.formaPagamento, parcel.tipoCartao), valueCentavos: parcel.valorCentavos })), details: item.detalhes?.map((detail) => ["Valor retirado", "Fica no caixa"].includes(detail.label) ? { ...detail, value: formatarCentavos(Number(detail.value)) } : detail) };
  return receiptFromSale(item);
}

export function CashHistoryPanel() {
  const [receipt, setReceipt] = useState<ReceiptDocument | null>(null);
  const [search, setSearch] = useState("");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const { data = [], isLoading, refetch, isFetching } = useVendas({ limit: 200, busca: search || undefined, dataInicio: inicio || undefined, dataFim: fim || undefined });
  const registros = useMemo(() => data.filter((item) => item.tipo !== "debito_comanda"), [data]);
  return <section className="rounded-xl border border-border bg-surface-elevated overflow-hidden"><header className="px-4 py-3 border-b border-border space-y-3"><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><History className="w-4 h-4 text-gold"/><div><h2 className="font-semibold text-sm">Histórico e comprovantes</h2><p className="text-xs text-text-muted">Vendas, recebimentos e operações de caixa.</p></div></div><Button size="icon-sm" variant="ghost" aria-label="Atualizar histórico" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`}/></Button></div><div className="grid gap-2 sm:grid-cols-3"><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar comprovante" aria-label="Buscar comprovante" className="h-8"/><Input value={inicio} onChange={(event) => setInicio(event.target.value)} type="date" aria-label="Início" className="h-8"/><Input value={fim} onChange={(event) => setFim(event.target.value)} type="date" aria-label="Fim" className="h-8"/></div></header><div className="max-h-[420px] overflow-y-auto divide-y divide-border">{isLoading && <p className="p-4 text-sm text-text-muted">Carregando histórico...</p>}{!isLoading && !registros.length && <p className="p-4 text-sm text-text-muted">Nenhum comprovante disponível.</p>}{registros.map((item) => <article key={item.historicoId || `${item.tipo}-${item.id}`} className="flex items-center justify-between gap-3 p-4"><div className="min-w-0"><p className="text-sm font-medium truncate">{item.tipo === "abertura_caixa" ? "Abertura de caixa" : item.tipo === "fechamento_caixa" ? "Fechamento de caixa" : item.tipo === "sangria_caixa" ? "Sangria de caixa" : item.tipo === "recebimento_comanda" ? `Recebimento · ${item.clienteLabel || item.comandaLabel || "Comanda"}` : "Venda"}</p><p className="text-xs text-text-muted">{item.createdAt ? new Date(item.createdAt).toLocaleString("pt-BR") : "Data não informada"} · {item.formaPagamentoLabel || ""}</p></div><div className="flex items-center gap-2"><strong className="font-mono text-sm text-gold">{formatarCentavos(item.totalCentavos ?? Math.round((item.totalFinal ?? item.total) * 100))}</strong><Button size="icon-sm" variant="outline" aria-label="Ver comprovante" onClick={() => setReceipt(receiptFromHistory(item))}><Printer className="w-3.5 h-3.5"/></Button></div></article>)}</div><ReceiptPreviewDialog open={Boolean(receipt)} onOpenChange={(open) => !open && setReceipt(null)} receipt={receipt}/></section>;
}
