import Link from "next/link";
import { Package } from "lucide-react";
import type { DashboardV1 } from "@/lib/services/dashboard-service";
import { formatarMoedaDashboard } from "./dashboard-format";

export function DashboardTopProducts({ produtos }: { produtos: DashboardV1["topProdutos"] }) {
  return <section className="rounded-xl border border-border bg-surface-elevated p-4" aria-labelledby="top-produtos-dashboard">
    <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><Package className="h-4 w-4 text-gold" /><div><h2 id="top-produtos-dashboard" className="text-sm font-semibold">Produtos mais vendidos</h2><p className="text-xs text-text-secondary">Classificação por quantidade vendida</p></div></div><Link href="/produtos" className="text-xs text-gold hover:underline">Ver catálogo</Link></div>
    {produtos.length ? <ol className="mt-3 divide-y divide-border">{produtos.map((produto, indice) => <li className="flex items-center gap-3 py-2.5" key={produto.produtoId}><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface text-xs text-text-secondary">{indice + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{produto.nome}</p><p className="text-xs text-text-secondary">{produto.quantidade} unidade(s) vendida(s)</p></div><strong className="shrink-0 text-sm">{formatarMoedaDashboard(produto.totalCentavos)}</strong></li>)}</ol> : <p className="py-10 text-center text-sm text-text-muted">Ainda não há produtos vendidos neste período.</p>}
  </section>;
}
