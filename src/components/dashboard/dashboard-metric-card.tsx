import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type DashboardMetricCardProps = {
  titulo: string;
  valor: string;
  descricao: string;
  comparacao?: number | null;
  href: string;
  icone: LucideIcon;
};

export function DashboardMetricCard({ titulo, valor, descricao, comparacao, href, icone: Icon }: DashboardMetricCardProps) {
  const comparacaoDisponivel = typeof comparacao === "number";
  const comparacaoTexto = comparacao === undefined ? null : comparacaoDisponivel ? `${comparacao >= 0 ? "+" : ""}${comparacao}%` : "Sem base";
  const classeComparacao = comparacao === undefined || comparacao === null ? "text-text-muted" : comparacao >= 0 ? "text-success" : "text-danger";
  const ComparacaoIcon = comparacao === undefined || comparacao === null ? Minus : comparacao >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <Link href={href} className="group rounded-xl border border-border bg-surface-elevated p-4 shadow-sm transition-colors hover:border-gold/40 hover:bg-surface-hover">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-text-secondary">{titulo}</p>
          <strong className="mt-1.5 block text-2xl font-semibold leading-none tracking-tight text-text-primary">{valor}</strong>
        </div>
        <span className="rounded-lg border border-gold/20 bg-gold/10 p-2 text-gold"><Icon className="h-4 w-4" aria-hidden="true" /></span>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2 text-xs">
        <span className="text-text-secondary">{descricao}</span>
        {comparacaoTexto !== null && <span className={`inline-flex items-center gap-1 font-medium ${classeComparacao}`}><ComparacaoIcon className="h-3.5 w-3.5" aria-hidden="true" />{comparacaoTexto}{comparacaoDisponivel && <span className="sr-only"> em relação ao período anterior</span>}</span>}
      </div>
    </Link>
  );
}
