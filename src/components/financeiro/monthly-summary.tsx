import { formatarCentavos } from "@/hooks/use-caixa";
import type { ResumoMensalAPI } from "@/hooks/use-financeiro";

export function MonthlySummary({ resumo }: { resumo: ResumoMensalAPI }) {
  const cards = [["Recebido", resumo.totalRecebidoCentavos], ["Despesas gerais", resumo.despesasCentavos], ["Compras de estoque", resumo.comprasCentavos], ["Resultado do mês", resumo.resultadoCentavos]] as const;
  return <section aria-label="Resultado mensal" className="space-y-3"><div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{cards.map(([label, value]) => <div key={label} className="rounded-xl border border-border bg-surface-elevated p-4"><p className="text-xs text-text-muted">{label}</p><p className="mt-1 text-lg font-semibold">{formatarCentavos(value)}</p></div>)}</div><p className="text-xs text-text-muted">O fundo inicial e os saldos ainda não pagos das comandas não entram no resultado.</p>
    <div className="rounded-xl border border-border bg-surface-elevated p-4"><h2 className="font-semibold text-sm mb-2">Compras de estoque no mês</h2>{resumo.compras.length ? <ul className="divide-y divide-border text-sm">{resumo.compras.map((compra) => <li key={compra.id} className="flex justify-between gap-3 py-2"><span>{compra.data}{compra.observacao ? ` · ${compra.observacao}` : ""}</span><span>{formatarCentavos(compra.custoTotalCentavos)}</span></li>)}</ul> : <p className="text-sm text-text-muted">Nenhuma compra registrada neste mês.</p>}</div>
  </section>;
}
