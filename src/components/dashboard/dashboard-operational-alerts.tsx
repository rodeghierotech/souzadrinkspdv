import Link from "next/link";
import { AlertTriangle, ClipboardList, PackageX } from "lucide-react";
import type { DashboardV1 } from "@/lib/services/dashboard-service";
import { Badge } from "@/components/ui/badge";
import { formatarMoedaDashboard } from "./dashboard-format";

export function DashboardOperationalAlerts({ comandas, alertasEstoque }: Pick<DashboardV1, "comandas" | "alertasEstoque">) {
  const temAlertas = comandas.antigas > 0 || alertasEstoque.baixos.length > 0 || alertasEstoque.semEstoque.length > 0;
  const semMinimo = alertasEstoque.semMinimoConfigurado.length;
  return <section className="rounded-xl border border-border bg-surface-elevated p-4" aria-labelledby="operacao-dashboard">
    <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-gold" /><h2 id="operacao-dashboard" className="text-sm font-semibold">Atenção operacional</h2></div><Link href="/pdv" className="text-xs text-gold hover:underline">Abrir PDV</Link></div>
    <div className="mt-4 grid gap-2 sm:grid-cols-3">
      <Link href="/pdv" className="rounded-lg border border-border bg-surface p-3 transition-colors hover:border-warning/50"><ClipboardList className="h-4 w-4 text-warning" /><p className="mt-2 text-xl font-semibold">{comandas.antigas}</p><p className="text-xs text-text-secondary">Comandas há +24h</p><p className="mt-1 text-xs text-text-muted">{comandas.antigas ? "Requer atenção" : "Nenhuma pendência antiga"}</p></Link>
      <Link href="/produtos" className="rounded-lg border border-border bg-surface p-3 transition-colors hover:border-warning/50"><PackageX className="h-4 w-4 text-warning" /><p className="mt-2 text-xl font-semibold">{alertasEstoque.baixos.length}</p><p className="text-xs text-text-secondary">Estoque baixo</p><p className="mt-1 text-xs text-text-muted">No limite configurado</p></Link>
      <Link href="/produtos" className="rounded-lg border border-border bg-surface p-3 transition-colors hover:border-danger/50"><PackageX className="h-4 w-4 text-danger" /><p className="mt-2 text-xl font-semibold">{alertasEstoque.semEstoque.length}</p><p className="text-xs text-text-secondary">Sem estoque</p><p className="mt-1 text-xs text-text-muted">Produto indisponível</p></Link>
    </div>
    {temAlertas ? <div className="mt-4 space-y-2 text-xs">{comandas.antigas > 0 && <p className="rounded-md border border-warning/20 bg-warning/10 px-3 py-2 text-warning">{comandas.antigas} comanda(s) aberta(s) há mais de 24 horas.</p>}{alertasEstoque.semEstoque.slice(0, 2).map((item) => <p className="flex items-center justify-between rounded-md border border-danger/20 bg-danger/10 px-3 py-2 text-danger" key={item.produtoId}><span className="truncate">{item.nome}</span><Badge variant="destructive">Sem estoque</Badge></p>)}{alertasEstoque.baixos.slice(0, 2).map((item) => <p className="flex items-center justify-between rounded-md border border-warning/20 bg-warning/10 px-3 py-2 text-warning" key={item.produtoId}><span className="truncate">{item.nome}</span><Badge>Baixo</Badge></p>)}</div> : <p className="mt-4 text-center text-sm text-text-muted">Nenhum alerta crítico no momento.</p>}
    {semMinimo > 0 && <p className="mt-3 rounded-md border border-border bg-surface px-3 py-2 text-xs text-text-secondary">{semMinimo} produto(s) com controle de estoque ainda não possuem mínimo configurado.</p>}
  </section>;
}
