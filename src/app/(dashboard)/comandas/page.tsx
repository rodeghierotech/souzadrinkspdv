"use client";

import { useState, useMemo } from "react";
import { useComandasHistorico } from "@/hooks/use-comandas";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { ComandaDetail } from "@/components/pdv/comanda-detail";
import {
  History, Clock, CheckCircle, XCircle, ClipboardList,
  RefreshCw, ShoppingBag, TrendingUp, CalendarDays, Printer, X,
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { gerarComprovante } from "@/lib/utils/gerar-comprovante";
import type { ComandaAPI } from "@/types";
import { cn } from "@/lib/utils";

// ─── Helpers de data ──────────────────────────────────────────────────────────

function toLocalDate(d: Date): string {
  const y   = d.getFullYear();
  const m   = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
const hoje   = () => toLocalDate(new Date());
const ontem  = () => { const d = new Date(); d.setDate(d.getDate() - 1); return toLocalDate(d); };
const ha7d   = () => { const d = new Date(); d.setDate(d.getDate() - 6); return toLocalDate(d); };

const STATUS_TABS = [
  { value: "todos",     label: "Todas",      icon: ClipboardList },
  { value: "aberta",    label: "Abertas",    icon: Clock         },
  { value: "fechada",   label: "Fechadas",   icon: CheckCircle   },
  { value: "cancelada", label: "Canceladas", icon: XCircle       },
];

// ─── Página ───────────────────────────────────────────────────────────────────

export default function HistoricoPage() {
  const [status,     setStatus]     = useState("todos");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim,    setDataFim]    = useState("");
  const [selected,   setSelected]   = useState<ComandaAPI | null>(null);
  const [showDetail, setShowDetail] = useState(false);  // mobile fullscreen detail

  const { data: comandas = [], isLoading, refetch, isFetching } =
    useComandasHistorico({ status, dataInicio: dataInicio || undefined, dataFim: dataFim || undefined });

  // Filtro client-side como fallback de segurança
  const comandasFiltradas = useMemo(() => {
    if (!dataInicio && !dataFim) return comandas;
    return comandas.filter((c) => {
      const ts = c.createdAt ? new Date(c.createdAt).getTime() : 0;
      if (dataInicio && ts < new Date(dataInicio + "T00:00:00").getTime()) return false;
      if (dataFim    && ts > new Date(dataFim    + "T23:59:59").getTime()) return false;
      return true;
    });
  }, [comandas, dataInicio, dataFim]);

  const stats = useMemo(() => {
    const fechadas   = comandasFiltradas.filter((c) => c.status === "fechada");
    const abertas    = comandasFiltradas.filter((c) => c.status === "aberta");
    const canceladas = comandasFiltradas.filter((c) => c.status === "cancelada");
    const faturamento = fechadas.reduce((a, c) => a + c.total, 0);
    const ticketMedio = fechadas.length > 0 ? faturamento / fechadas.length : 0;
    const totalItens  = fechadas.reduce((a, c) => a + c.itens.reduce((b, i) => b + i.quantidade, 0), 0);
    return { abertas: abertas.length, fechadas: fechadas.length, canceladas: canceladas.length, faturamento, ticketMedio, totalItens };
  }, [comandasFiltradas]);

  const periodoLabel = useMemo(() => {
    if (!dataInicio && !dataFim) return null;
    const fmt = (s: string) => new Date(s + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
    if (dataInicio && dataFim) return `${fmt(dataInicio)} → ${fmt(dataFim)}`;
    if (dataInicio) return `A partir de ${fmt(dataInicio)}`;
    return `Até ${fmt(dataFim!)}`;
  }, [dataInicio, dataFim]);

  const temFiltro = !!dataInicio || !!dataFim;

  function limparPeriodo() { setDataInicio(""); setDataFim(""); setSelected(null); }

  function handleReprint(comanda: ComandaAPI) {
    gerarComprovante({
      identificador: comanda.identificador,
      itens: comanda.itens.map((item) => ({
        nome:       item.produto.nome,
        quantidade: item.quantidade,
        preco:      item.precoUnitario,
      })),
      total:      comanda.total,
      data:       comanda.fechadaAt ?? comanda.createdAt,
      observacao: comanda.observacao,
    });
  }

  function handleOpenDetail(comanda: ComandaAPI) {
    setSelected(comanda);
    setShowDetail(true);
  }

  function handleCloseDetail() {
    setShowDetail(false);
    setSelected(null);
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="h-full flex flex-col overflow-hidden relative">

      {/* ── Header ── */}
      <header className="px-4 py-3 border-b border-border shrink-0 bg-surface space-y-3">

        {/* Título + refresh */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <History className="w-4 h-4 text-gold shrink-0" />
            <h1 className="text-text-primary font-semibold text-sm truncate">Histórico</h1>
            <span className="text-text-muted text-xs shrink-0">
              {comandasFiltradas.length} resultado{comandasFiltradas.length !== 1 ? "s" : ""}
            </span>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={() => refetch()} disabled={isFetching} title="Atualizar">
            <RefreshCw className={cn("w-3.5 h-3.5", isFetching && "animate-spin")} />
          </Button>
        </div>

        {/* Filtro de período — layout vertical no mobile */}
        <div className="space-y-2">
          {/* Linha 1: Botões rápidos */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {[
              { label: "Hoje",   fn: () => { setDataInicio(hoje());  setDataFim(hoje());  setSelected(null); } },
              { label: "Ontem",  fn: () => { setDataInicio(ontem()); setDataFim(ontem()); setSelected(null); } },
              { label: "7 dias", fn: () => { setDataInicio(ha7d());  setDataFim(hoje());  setSelected(null); } },
            ].map(({ label, fn }) => (
              <button
                key={label}
                onClick={fn}
                className={cn(
                  "text-xs px-3 py-1.5 rounded-lg border font-medium transition-all shrink-0",
                  (label === "Hoje"   && dataInicio === hoje()  && dataFim === hoje())  ||
                  (label === "Ontem"  && dataInicio === ontem() && dataFim === ontem()) ||
                  (label === "7 dias" && dataInicio === ha7d()  && dataFim === hoje())
                    ? "bg-gold/10 border-gold/35 text-gold"
                    : "border-border text-text-muted hover:border-gold/20 hover:text-text-secondary"
                )}
              >
                {label}
              </button>
            ))}
            {temFiltro && (
              <button
                onClick={limparPeriodo}
                className="h-7 w-7 flex items-center justify-center shrink-0 rounded-lg border border-border text-text-muted hover:border-danger/30 hover:text-danger hover:bg-danger/5 transition-all ml-auto"
                title="Limpar período"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Linha 2: Inputs de data lado a lado (compactos) */}
          <div className="flex items-center gap-2">
            <span className="text-text-muted text-xs shrink-0">De:</span>
            <input
              type="date"
              value={dataInicio}
              max={dataFim || undefined}
              onChange={(e) => { setDataInicio(e.target.value); setSelected(null); }}
              className={cn(
                "flex-1 min-w-0 h-8 px-2 text-xs rounded-lg border transition-all",
                "bg-surface text-text-primary [color-scheme:dark]",
                "focus:outline-none focus:ring-1 focus:ring-gold/30 focus:border-gold/50",
                dataInicio ? "border-gold/35 text-gold" : "border-border"
              )}
            />
            <span className="text-text-muted text-xs shrink-0">Até:</span>
            <input
              type="date"
              value={dataFim}
              min={dataInicio || undefined}
              onChange={(e) => { setDataFim(e.target.value); setSelected(null); }}
              className={cn(
                "flex-1 min-w-0 h-8 px-2 text-xs rounded-lg border transition-all",
                "bg-surface text-text-primary [color-scheme:dark]",
                "focus:outline-none focus:ring-1 focus:ring-gold/30 focus:border-gold/50",
                dataFim ? "border-gold/35 text-gold" : "border-border"
              )}
            />
          </div>

          {/* Label do período ativo */}
          {periodoLabel && (
            <div className="flex items-center gap-1.5 text-xs text-gold/80">
              <CalendarDays className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{periodoLabel}</span>
            </div>
          )}
        </div>

        {/* Estatísticas — linha única scrollável no mobile, 4 colunas no desktop */}
        <div className="flex md:grid md:grid-cols-4 gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {/* Faturamento */}
          <div className="flex-shrink-0 w-[160px] md:w-auto md:col-span-1 bg-gold/8 border border-gold/20 rounded-xl px-3 py-2.5">
            <div className="flex items-center gap-1.5 mb-0.5">
              <TrendingUp className="w-3.5 h-3.5 text-gold" />
              <span className="text-gold text-[11px] font-medium uppercase tracking-wide whitespace-nowrap">Faturado</span>
            </div>
            <p className="text-gold text-lg font-bold font-mono" style={{ fontFamily: "'Playfair Display', serif" }}>
              {formatCurrency(stats.faturamento)}
            </p>
            {stats.fechadas > 0 && (
              <p className="text-gold/60 text-[11px] mt-0.5 whitespace-nowrap">
                ticket: {formatCurrency(stats.ticketMedio)}
              </p>
            )}
          </div>

          {[
            { label: "Fechadas",   value: stats.fechadas,   icon: CheckCircle, color: "text-success" },
            { label: "Abertas",    value: stats.abertas,    icon: Clock,       color: "text-warning" },
            { label: "Canceladas", value: stats.canceladas, icon: XCircle,     color: "text-danger"  },
          ].map(({ label, value, icon: Icon, color }) => (
            <div
              key={label}
              className="flex-shrink-0 w-[100px] md:w-auto bg-surface-elevated border border-border rounded-xl px-3 py-2.5"
            >
              <div className="flex items-center gap-1.5 mb-0.5">
                <Icon className={cn("w-3.5 h-3.5 shrink-0", color)} />
                <span className="text-text-muted text-[11px] font-medium uppercase tracking-wide whitespace-nowrap">{label}</span>
              </div>
              <p className="text-text-primary text-xl font-bold">{value}</p>
            </div>
          ))}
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
                    "whitespace-nowrap transition-all border shrink-0",
                    status === tab.value
                      ? "bg-gold/10 border-gold/30 text-gold"
                      : "border-transparent text-text-muted hover:text-text-secondary hover:bg-surface-hover"
                  )}
                >
                  <Icon className="w-3 h-3" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.label.split("s")[0]}</span>
                </button>
              );
            })}
          </div>

          <ScrollArea className="flex-1">
            <div className="p-3 md:p-4">
              {isLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-20 rounded-xl bg-surface-elevated border border-border shimmer-bg" />
                  ))}
                </div>
              ) : comandasFiltradas.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <ClipboardList className="w-10 h-10 text-text-muted/30 mb-3" />
                  <p className="text-text-secondary text-sm">
                    {temFiltro ? "Nenhuma comanda neste período" : "Nenhuma comanda encontrada"}
                  </p>
                  {temFiltro && (
                    <button onClick={limparPeriodo} className="text-gold text-xs mt-2 hover:underline">
                      Ver todas as datas
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {comandasFiltradas.map((comanda, i) => {
                    const totalItens = comanda.itens.reduce((a, it) => a + it.quantidade, 0);
                    const isSelected = selected?.id === comanda.id;

                    return (
                      <div
                        key={comanda.id}
                        className={cn(
                          "rounded-xl border transition-all animate-fade-in group overflow-hidden",
                          isSelected
                            ? "bg-gold/5 border-gold/30"
                            : "bg-surface-elevated border-border hover:border-gold/20"
                        )}
                        style={{ animationDelay: `${Math.min(i * 15, 300)}ms` }}
                      >
                        {/* Área principal clicável */}
                        <button
                          onClick={() => {
                            if (window.innerWidth >= 1024) {
                              setSelected(isSelected ? null : comanda);
                            } else {
                              handleOpenDetail(comanda);
                            }
                          }}
                          className="w-full text-left p-3.5 focus:outline-none"
                        >
                          {/* Linha 1: identificador + total (nunca quebra) */}
                          <div className="flex items-start justify-between gap-2 mb-1.5">
                            <span
                              className="font-bold text-text-primary group-hover:text-gold transition-colors leading-tight truncate"
                              style={{ fontFamily: "'Playfair Display', serif" }}
                            >
                              {comanda.identificador}
                            </span>
                            <span className={cn(
                              "font-bold text-base font-mono shrink-0 ml-2",
                              comanda.status === "fechada" ? "text-gold" : "text-text-primary"
                            )}>
                              {formatCurrency(comanda.total)}
                            </span>
                          </div>

                          {/* Linha 2: status + data */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={cn(
                              "text-[10px] px-1.5 py-0.5 rounded-full border font-medium shrink-0",
                              comanda.status === "aberta"
                                ? "text-success border-success/30 bg-success/5"
                                : comanda.status === "fechada"
                                ? "text-text-muted border-border bg-surface"
                                : "text-danger border-danger/20 bg-danger/5"
                            )}>
                              {comanda.status}
                            </span>
                            <span className="flex items-center gap-1 text-xs text-text-muted shrink-0">
                              <Clock className="w-3 h-3 shrink-0" />
                              {formatDate(comanda.createdAt)}
                            </span>
                            <span className="flex items-center gap-1 text-xs text-text-muted shrink-0">
                              <ShoppingBag className="w-3 h-3 shrink-0" />
                              {totalItens} {totalItens === 1 ? "item" : "itens"}
                            </span>
                          </div>

                          {comanda.observacao && (
                            <p className="text-text-muted text-xs italic mt-1.5 truncate">
                              "{comanda.observacao}"
                            </p>
                          )}
                        </button>

                        {/* Botão reimprimir */}
                        {comanda.itens.length > 0 && (
                          <div className={cn(
                            "flex items-center gap-2 px-3.5 pb-3",
                            "md:max-h-0 md:opacity-0 md:overflow-hidden",
                            "md:group-hover:max-h-10 md:group-hover:opacity-100",
                            "md:transition-all md:duration-200",
                            isSelected && "md:max-h-10 md:opacity-100"
                          )}>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 text-xs gap-1.5 text-text-muted hover:text-text-primary"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleReprint(comanda);
                              }}
                            >
                              <Printer className="w-3 h-3" />
                              Reimprimir
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </ScrollArea>
        </div>

        {/* ── Painel detalhe — desktop only ── */}
        {selected && (
          <div className="hidden lg:flex w-[320px] shrink-0 border-l border-border overflow-hidden flex-col">
            <ComandaDetail
              mutationsEnabled={false}
              comanda={selected}
              onClose={() => setSelected(null)}
            />
          </div>
        )}
      </div>

      {/* ── Modal fullscreen de detalhe — mobile only ── */}
      {showDetail && selected && (
        <div className="lg:hidden absolute inset-0 z-40 bg-surface animate-fade-in flex flex-col">
          <div className="flex items-center gap-3 px-4 py-3 border-b border-border shrink-0">
            <button
              onClick={handleCloseDetail}
              className="flex items-center gap-1.5 text-text-muted hover:text-text-primary transition-colors text-sm"
            >
              <X className="w-4 h-4" />
              Fechar
            </button>
            <span className="text-text-primary font-semibold text-sm truncate flex-1">
              {selected.identificador}
            </span>
          </div>
          <div className="flex-1 overflow-hidden">
            <ComandaDetail
              mutationsEnabled={false}
              comanda={selected}
              onClose={handleCloseDetail}
            />
          </div>
        </div>
      )}
    </div>
  );
}
