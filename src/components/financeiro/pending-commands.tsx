import { formatarCentavos } from "@/hooks/use-caixa";

export function PendingCommands({ totalCentavos }: { totalCentavos: number }) {
  return <section aria-label="Comandas pendentes" className="rounded-xl border border-border bg-surface-elevated p-4"><h2 className="font-semibold text-sm">Comandas pendentes</h2><p className="mt-1 text-lg font-semibold">{formatarCentavos(totalCentavos)}</p><p className="text-xs text-text-muted">Saldo a receber, fora da receita realizada do mês.</p></section>;
}
