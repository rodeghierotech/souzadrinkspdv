import Link from "next/link";
import { ArrowUpRight, ReceiptText } from "lucide-react";
import type { DashboardV1 } from "@/lib/services/dashboard-service";
import { Badge } from "@/components/ui/badge";
import { formatarDataHoraDashboard, formatarMoedaDashboard } from "./dashboard-format";

const TIPOS = { venda_rapida: "Venda rápida", comanda: "Consumo em comanda", dividida: "Venda dividida" } as const;
const SITUACOES_COMANDA = { aberta: "Comanda aberta", fechada: "Comanda fechada", cancelada: "Comanda cancelada" } as const;

export function DashboardRecentSales({ vendas }: { vendas: DashboardV1["ultimasVendas"] }) {
  return <section className="rounded-xl border border-border bg-surface-elevated p-4" aria-labelledby="ultimas-vendas-dashboard">
    <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><ReceiptText className="h-4 w-4 text-gold" /><div><h2 id="ultimas-vendas-dashboard" className="text-sm font-semibold">Últimas movimentações de venda</h2><p className="text-xs text-text-secondary">Lançamentos mais recentes, independentemente do período</p></div></div><Link href="/caixa" className="text-xs text-gold hover:underline">Histórico</Link></div>
    {vendas.length ? <div className="mt-2 divide-y divide-border">{vendas.map((venda) => <div className="flex items-center gap-3 py-2.5" key={venda.consumoId}><span className="rounded-lg bg-surface p-2 text-gold"><ReceiptText className="h-4 w-4" /></span><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><p className="truncate text-sm font-medium">{venda.descricao}</p><span className="shrink-0 text-xs text-text-muted">{formatarDataHoraDashboard(venda.createdAt)}</span></div><div className="mt-1 flex flex-wrap items-center gap-1.5"><Badge variant="outline">{TIPOS[venda.tipo]}</Badge>{venda.situacaoComanda && <Badge variant={venda.situacaoComanda === "aberta" ? "success" : "secondary"}>{SITUACOES_COMANDA[venda.situacaoComanda]}</Badge>}<span className="truncate text-xs text-text-secondary">{venda.formaPagamentoLabel}</span></div></div><strong className="shrink-0 text-sm">{formatarMoedaDashboard(venda.totalCentavos)}</strong><ArrowUpRight className="h-4 w-4 text-text-muted" aria-hidden="true" /></div>)}</div> : <p className="py-10 text-center text-sm text-text-muted">Nenhuma venda concluída ainda.</p>}
  </section>;
}
