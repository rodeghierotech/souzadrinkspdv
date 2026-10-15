import { CalendarDays, CircleDot } from "lucide-react";
import type { CaixaAtualAPI } from "@/hooks/use-caixa";
import { cn } from "@/lib/utils";

export function QuickSaleHeader({ caixaAtual, caixaLoading }: { caixaAtual: CaixaAtualAPI | undefined; caixaLoading: boolean }) {
  const aberto = caixaAtual?.sessao.status === "aberto";
  const status = caixaLoading ? "Consultando caixa" : aberto ? "Caixa aberto" : "Caixa fechado";
  const data = caixaAtual?.sessao.dataOperacional ?? caixaAtual?.dataOperacionalHoje;

  return (
    <header className="flex min-h-[60px] shrink-0 items-center justify-between gap-4 border-b border-border bg-surface px-4 py-2.5 sm:px-5">
      <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight text-text-primary">Venda Rápida</h1>
          <p className="truncate text-xs text-text-muted">Sem comanda, pagamento imediato</p>
      </div>

      <div className="flex shrink-0 items-center gap-2 text-xs" aria-live="polite">
        <span className={cn("hidden items-center gap-1.5 rounded-md border px-2 py-1 sm:flex", aberto ? "border-success/20 bg-success/5 text-success" : "border-danger/20 bg-danger/5 text-danger")}>
          <CircleDot className="size-3" aria-hidden="true" />
          {status}
        </span>
        {data && <span className="hidden items-center gap-1.5 text-text-muted md:flex"><CalendarDays className="size-3" aria-hidden="true" />{data}</span>}
      </div>
    </header>
  );
}
