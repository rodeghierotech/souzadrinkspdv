"use client";

import { useState, useMemo } from "react";
import { useComandasHistorico } from "@/hooks/use-comandas";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { ComandaDetail } from "@/components/pdv/comanda-detail";
import { DateFilter } from "@/components/pdv/date-filter";
import {
  History,
  Clock,
  CheckCircle,
  XCircle,
  ClipboardList,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  CalendarDays,
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { ComandaAPI } from "@/types";
import { cn } from "@/lib/utils";

const STATUS_TABS = [
  { value: "todos", label: "Todas", icon: ClipboardList },
  { value: "aberta", label: "Abertas", icon: Clock },
  { value: "fechada", label: "Fechadas", icon: CheckCircle },
  { value: "cancelada", label: "Canceladas", icon: XCircle },
];

export default function HistoricoPage() {
  const [status, setStatus] = useState("todos");
  const [date, setDate] = useState(""); // "YYYY-MM-DD" ou ""
  const [selected, setSelected] = useState<ComandaAPI | null>(null);

  const { data: comandas = [], isLoading, refetch, isFetching } =
    useComandasHistorico({ status, date: date || undefined });

  // ── Estatísticas derivadas — recalculam a cada mudança de filtro ──────────
  const stats = useMemo(() => {
    const abertas = comandas.filter((c) => c.status === "aberta");
    const fechadas = comandas.filter((c) => c.status === "fechada");
    const canceladas = comandas.filter((c) => c.status === "cancelada");

    const faturamento = fechadas.reduce((a, c) => a + c.total, 0);
    const ticketMedio = fechadas.length > 0 ? faturamento / fechadas.length : 0;
    const totalItens = fechadas.reduce(
      (a, c) => a + c.itens.reduce((b, i) => b + i.quantidade, 0),
      0
    );

    return { abertas: abertas.length, fechadas: fechadas.length, canceladas: canceladas.length, faturamento, ticketMedio, totalItens };
  }, [comandas]);

  const dateLabel = date
    ? new Date(date + "T00:00:00").toLocaleDateString("pt-BR", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* ── Header ── */}
      <header className="px-5 py-3 border-b border-border shrink-0 bg-surface space-y-3">
        {/* Linha 1: título + filtros + refresh */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="w-4 h-4 text-gold" />
            <h1 className="text-text-primary font-semibold text-sm">
              Histórico
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {/* Date filter */}
            <DateFilter value={date} onChange={(d) => { setDate(d); setSelected(null); }} />

            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => refetch()}
              disabled={isFetching}
              title="Atualizar"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", isFetching && "animate-spin")} />
            </Button>
          </div>
        </div>

        {/* Período selecionado */}
        {dateLabel && (
          <div className="flex items-center gap-1.5 text-xs text-gold/80">
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Exibindo: {dateLabel}</span>
          </div>
        )}

        {/* Linha 2: estatísticas */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {/* Faturamento — destaque */}
          <div className="col-span-2 sm:col-span-1 bg-gold/8 border border-gold/20 rounded-xl px-3 py-2.5">
            <div className="flex items-center gap-1.5 mb-0.5">
              <TrendingUp className="w-3.5 h-3.5 text-gold" />
              <span className="text-gold text-[11px] font-medium uppercase tracking-wide">
                {date ? "Faturado no dia" : "Faturado (filtro)"}
              </span>
            </div>
            <p
              className="text-gold text-xl font-bold font-mono leading-tight"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              {formatCurrency(stats.faturamento)}
            </p>
            {stats.fechadas > 0 && (
              <p className="text-gold/60 text-[11px] mt-0.5">
                ticket médio: {formatCurrency(stats.ticketMedio)}
              </p>
            )}
          </div>

          {/* Fechadas */}
          <div className="bg-surface-elevated border border-border rounded-xl px-3 py-2.5">
            <div className="flex items-center gap-1.5 mb-0.5">
              <CheckCircle className="w-3.5 h-3.5 text-success" />
              <span className="text-text-muted text-[11px] font-medium uppercase tracking-wide">Fechadas</span>
            </div>
            <p className="text-text-primary text-xl font-bold">{stats.fechadas}</p>
            {stats.totalItens > 0 && (
              <p className="text-text-muted text-[11px] mt-0.5">
                {stats.totalItens} itens vendidos
              </p>
            )}
          </div>

          {/* Abertas */}
          <div className="bg-surface-elevated border border-border rounded-xl px-3 py-2.5">
            <div className="flex items-center gap-1.5 mb-0.5">
              <Clock className="w-3.5 h-3.5 text-warning" />
              <span className="text-text-muted text-[11px] font-medium uppercase tracking-wide">Abertas</span>
            </div>
            <p className="text-text-primary text-xl font-bold">{stats.abertas}</p>
          </div>

          {/* Canceladas */}
          <div className="bg-surface-elevated border border-border rounded-xl px-3 py-2.5">
            <div className="flex items-center gap-1.5 mb-0.5">
              <XCircle className="w-3.5 h-3.5 text-danger" />
              <span className="text-text-muted text-[11px] font-medium uppercase tracking-wide">Canceladas</span>
            </div>
            <p className="text-text-primary text-xl font-bold">{stats.canceladas}</p>
          </div>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* ── Lista ── */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Status tabs */}
          <div className="flex gap-1 px-4 py-2.5 border-b border-border shrink-0 overflow-x-auto no-scrollbar">
            {STATUS_TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.value}
                  onClick={() => { setStatus(tab.value); setSelected(null); }}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium",
                    "whitespace-nowrap transition-all duration-150 border shrink-0",
                    status === tab.value
                      ? "bg-gold/10 border-gold/30 text-gold"
                      : "border-transparent text-text-muted hover:text-text-secondary hover:bg-surface-hover"
                  )}
                >
                  <Icon className="w-3 h-3" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <ScrollArea className="flex-1">
            <div className="p-4">
              {isLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-20 rounded-xl bg-surface-elevated border border-border shimmer-bg"
                    />
                  ))}
                </div>
              ) : comandas.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <ClipboardList className="w-10 h-10 text-text-muted/30 mb-3" />
                  <p className="text-text-secondary text-sm">
                    {date
                      ? "Nenhuma comanda neste dia"
                      : "Nenhuma comanda encontrada"}
                  </p>
                  {date && (
                    <button
                      onClick={() => setDate("")}
                      className="text-gold text-xs mt-2 hover:underline"
                    >
                      Ver todas as datas
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {comandas.map((comanda, i) => {
                    const totalItens = comanda.itens.reduce((a, it) => a + it.quantidade, 0);
                    const isSelected = selected?.id === comanda.id;

                    return (
                      <button
                        key={comanda.id}
                        onClick={() => setSelected(isSelected ? null : comanda)}
                        className={cn(
                          "w-full text-left p-4 rounded-xl border transition-all duration-150 animate-fade-in group",
                          "hover:border-gold/20 active:scale-[0.99]",
                          "focus:outline-none focus-visible:ring-1 focus-visible:ring-gold/30",
                          isSelected
                            ? "bg-gold/5 border-gold/30"
                            : "bg-surface-elevated border-border"
                        )}
                        style={{ animationDelay: `${Math.min(i * 20, 300)}ms` }}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            {/* Nome + badge status */}
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <span
                                className="font-bold text-text-primary group-hover:text-gold transition-colors"
                                style={{ fontFamily: "'Playfair Display', serif" }}
                              >
                                {comanda.identificador}
                              </span>
                              <span
                                className={cn(
                                  "text-[10px] px-1.5 py-0.5 rounded-full border font-medium shrink-0",
                                  comanda.status === "aberta"
                                    ? "text-success border-success/30 bg-success/5"
                                    : comanda.status === "fechada"
                                    ? "text-text-muted border-border bg-surface"
                                    : "text-danger border-danger/20 bg-danger/5"
                                )}
                              >
                                {comanda.status}
                              </span>
                            </div>

                            {/* Meta */}
                            <div className="flex items-center gap-3 text-xs text-text-muted flex-wrap">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {formatDate(comanda.createdAt)}
                              </span>
                              <span className="flex items-center gap-1">
                                <ShoppingBag className="w-3 h-3" />
                                {totalItens} {totalItens === 1 ? "item" : "itens"}
                              </span>
                            </div>

                            {comanda.observacao && (
                              <p className="text-text-muted text-xs italic mt-1 truncate">
                                &quot;{comanda.observacao}&quot;
                              </p>
                            )}
                          </div>

                          {/* Total */}
                          <div className="text-right shrink-0">
                            <p
                              className={cn(
                                "font-bold text-lg font-mono",
                                comanda.status === "fechada"
                                  ? "text-gold"
                                  : "text-text-primary"
                              )}
                            >
                              {formatCurrency(comanda.total)}
                            </p>
                            {comanda.fechadaAt && (
                              <p className="text-text-muted text-[10px]">
                                Fechada {formatDate(comanda.fechadaAt)}
                              </p>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </ScrollArea>
        </div>

        {/* ── Painel de detalhe ── */}
        {selected && (
          <div className="w-[320px] shrink-0 border-l border-border overflow-hidden">
            <ComandaDetail
              comanda={selected}
              onClose={() => setSelected(null)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
