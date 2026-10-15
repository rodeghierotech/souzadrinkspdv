import type { DashboardV1 } from "@/lib/services/dashboard-service";
import { CreditCard } from "lucide-react";
import { formatarMoedaDashboard } from "./dashboard-format";

export function DashboardPaymentDistribution({ recebimentos }: Pick<DashboardV1, "recebimentos">) {
  return <section className="rounded-xl border border-border bg-surface-elevated p-4" aria-labelledby="pagamentos-dashboard">
    <div className="flex items-center gap-2"><CreditCard className="h-4 w-4 text-gold" /><h2 id="pagamentos-dashboard" className="text-sm font-semibold">Recebimentos</h2></div>
    <p className="mt-1 text-xs text-text-muted">Confirmados no período selecionado</p>
    <strong className="mt-3 block text-xl">{formatarMoedaDashboard(recebimentos.totalCentavos)}</strong>
    {recebimentos.porMetodo.length ? <div className="mt-4 space-y-3">{recebimentos.porMetodo.map((metodo) => {
      const percentual = recebimentos.totalCentavos ? (metodo.valorCentavos / recebimentos.totalCentavos) * 100 : 0;
      return <div key={metodo.id}><div className="mb-1 flex justify-between gap-3 text-xs"><span className="text-text-secondary">{metodo.label}</span><strong>{formatarMoedaDashboard(metodo.valorCentavos)}</strong></div><div className="h-1.5 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-gold" style={{ width: `${percentual}%` }} /></div></div>;
    })}</div> : <p className="py-8 text-center text-sm text-text-muted">Nenhum recebimento confirmado.</p>}
  </section>;
}
