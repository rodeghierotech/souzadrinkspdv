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
  // Retorna "YYYY-MM-DD" no fuso local (evita off-by-one do toISOString em UTC)
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function hoje(): string {
  return toLocalDate(new Date());
}

function ontem(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toLocalDate(d);
}

function ha7Dias(): string {
  const d = new Date();
  d.setDate(d.getDate() - 6); // últimos 7 dias incluindo hoje
  return toLocalDate(d);
}

// ─── Constantes ───────────────────────────────────────────────────────────────

const STATUS_TABS = [
  { value: "todos",     label: "Todas",     icon: ClipboardList },
  { value: "aberta",    label: "Abertas",   icon: Clock         },
  { value: "fechada",   label: "Fechadas",  icon: CheckCircle   },
  { value: "cancelada", label: "Canceladas",icon: XCircle       },
];

// ─── Página ───────────────────────────────────────────────────────────────────

export default function HistoricoPage() {
  const [status, setStatus]         = useState("todos");
  const [dataInicio, setDataInicio] = useState<string>("");
  const [dataFim, setDataFim]       = useState<string>("");
  const [selected, setSelected]     = useState<ComandaAPI | null>(null);

  const { data: comandas = [], isLoading, refetch, isFetching } =
    useComandasHistorico({
      status,
      dataInicio: dataInicio || undefined,
      dataFim:    dataFim    || undefined,
    });

  // ── Filtro client-side como fallback de segurança ─────────────────────────
  // Garante que mesmo que a API retorne dados extra, o período seja respeitado.
  const comandasFiltradas = useMemo(() => {
    if (!dataInicio && !dataFim) return comandas;

    return comandas.filter((c) => {
      const ts = c.createdAt ? new Date(c.createdAt).getTime() : 0;
      if (dataInicio) {
        const inicio = new Date(dataInicio + "T00:00:00").getTime();
        if (ts < inicio) return false;
      }
      if (dataFim) {
        const fim = new Date(dataFim + "T23:59:59").getTime();
        if (ts > fim) return false;
      }
      return true;
    });
  }, [comandas, dataInicio, dataFim]);

  // ── Estatísticas sobre o conjunto filtrado ────────────────────────────────
  const stats = useMemo(() => {
    const fechadas   = comandasFiltradas.filter((c) => c.status === "fechada");
    const abertas    = comandasFiltradas.filter((c) => c.status === "aberta");
    const canceladas = comandasFiltradas.filter((c) => c.status === "cancelada");

    const faturamento  = fechadas.reduce((a, c) => a + c.total, 0);
    const ticketMedio  = fechadas.length > 0 ? faturamento / fechadas.length : 0;
    const totalItens   = fechadas.reduce(
      (a, c) => a + c.itens.reduce((b, i) => b + i.quantidade, 0), 0
    );

    return {
      abertas: abertas.length,
      fechadas: fechadas.length,
      canceladas: canceladas.length,
      faturamento,
      ticketMedio,
      totalItens,
    };
  }, [comandasFiltradas]);

  // ── Label do período selecionado ──────────────────────────────────────────
  const periodoLabel = useMemo(() => {
    if (!dataInicio && !dataFim) return null;
    const fmt = (s: string) =>
      new Date(s + "T00:00:00").toLocaleDateString("pt-BR", {
        day: "2-digit", month: "2-digit", year: "numeric",
      });
    if (dataInicio && dataFim)  return `${fmt(dataInicio)} até ${fmt(dataFim)}`;
    if (dataInicio)             return `A partir de ${fmt(dataInicio)}`;
    return `Até ${fmt(dataFim!)}`;
  }, [dataInicio, dataFim]);

  // ── Botões rápidos ────────────────────────────────────────────────────────
  function setHoje() {
    const d = hoje();
    setDataInicio(d);
    setDataFim(d);
    setSelected(null);
  }

  function setOntem() {
    const d = ontem();
    setDataInicio(d);
    setDataFim(d);
    setSelected(null);
  }

  function setUltimos7() {
    setDataInicio(ha7Dias());
    setDataFim(hoje());
    setSelected(null);
  }

  function limparPeriodo() {
    setDataInicio("");
    setDataFim("");
    setSelected(null);
  }

  // ── Reimprimir comprovante ────────────────────────────────────────────────
  function handleReprint(comanda: ComandaAPI) {
    gerarComprovante({
      identificador: comanda.identificador,
      itens: comanda.itens.map((item) => ({
        nome:       item.produto.nome,
        quantidade: item.quantidade,
        preco:      item.precoUnitario,
      })),
      total:       comanda.total,
      data:        comanda.fechadaAt ?? comanda.createdAt,
      observacao:  comanda.observacao,
    });
  }

  const temFiltro = !!dataInicio || !!dataFim;

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* ── Header ── */}
      <header className="px-5 py-3 border-b border-border shrink-0 bg-surface space-y-3">

        {/* Linha 1: título + refresh */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="w-4 h-4 text-gold" />
            <h1 className="text-text-primary font-semibold text-sm">Histórico</h1>
            <span className="text-text-muted text-xs">
              {comandasFiltradas.length} resultado{comandasFiltradas.length !== 1 ? "s" : ""}
            </span>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={() => refetch()} disabled={isFetching} title="Atualizar">
            <RefreshCw className={cn("w-3.5 h-3.5", isFetching && "animate-spin")} />
          </Button>
        </div>

        {/* Linha 2: Filtro por período */}
        <div className="space-y-2">
          {/* Inputs de data + botões rápidos */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Botões rápidos */}
            {(["Hoje", "Ontem", "7 dias"] as const).map((label) => (
              <button
                key={label}
                onClick={label === "Hoje" ? setHoje : label === "Ontem" ? setOntem : setUltimos7}
                className={cn(
                  "text-xs px-3 py-1.5 rounded-lg border font-medium transition-all shrink-0",
                  (label === "Hoje"   && dataInicio === hoje()   && dataFim === hoje())  ||
                  (label === "Ontem"  && dataInicio === ontem()  && dataFim === ontem()) ||
                  (label === "7 dias" && dataInicio === ha7Dias() && dataFim === hoje())
                    ? "bg-gold/10 border-gold/35 text-gold"
                    : "border-border text-text-muted hover:border-gold/20 hover:text-text-secondary"
                )}
              >
                {label}
              </button>
            ))}

            {/* Separador */}
            <span className="text-border text-xs hidden sm:inline">|</span>

            {/* Inputs manuais */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="text-text-muted text-xs whitespace-nowrap">De:</span>
                <input
                  type="date"
                  value={dataInicio}
                  max={dataFim || undefined}
                  onChange={(e) => { setDataInicio(e.target.value); setSelected(null); }}
                  className={cn(
                    "h-8 px-2 text-xs rounded-lg border transition-all",
                    "bg-surface text-text-primary [color-scheme:dark]",
                    "focus:outline-none focus:ring-1 focus:ring-gold/30 focus:border-gold/50",
                    dataInicio ? "border-gold/35 text-gold" : "border-border"
                  )}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-text-muted text-xs whitespace-nowrap">Até:</span>
                <input
                  type="date"
                  value={dataFim}
                  min={dataInicio || undefined}
                  onChange={(e) => { setDataFim(e.target.value); setSelected(null); }}
                  className={cn(
                    "h-8 px-2 text-xs rounded-lg border transition-all",
                    "bg-surface text-text-primary [color-scheme:dark]",
                    "focus:outline-none focus:ring-1 focus:ring-gold/30 focus:border-gold/50",
                    dataFim ? "border-gold/35 text-gold" : "border-border"
                  )}
                />
              </div>
              {/* Limpar período */}
              {temFiltro && (
                <button
                  onClick={limparPeriodo}
                  className="h-8 w-8 flex items-center justify-center rounded-lg border border-border text-text-muted hover:border-danger/30 hover:text-danger hover:bg-danger/5 transition-all"
                  title="Limpar filtro de período"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Label do período ativo */}
          {periodoLabel && (
            <div className="flex items-center gap-1.5 text-xs text-gold/80">
              <CalendarDays className="w-3.5 h-3.5" />
              <span>{periodoLabel}</span>
            </div>
          )}
        </div>

        {/* Linha 3: estatísticas */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="col-span-2 sm:col-span-1 bg-gold/8 border border-gold/20 rounded-xl px-3 py-2.5">
            <div className="flex items-center gap-1.5 mb-0.5">
              <TrendingUp className="w-3.5 h-3.5 text-gold" />
              <span className="text-gold text-[11px] font-medium uppercase tracking-wide">
                Faturado
              </span>
            </div>
            <p className="text-gold text-xl font-bold font-mono leading-tight" style={{ fontFamily: "'Playfair Display', serif" }}>
              {formatCurrency(stats.faturamento)}
            </p>
            {stats.fechadas > 0 && (
              <p className="text-gold/60 text-[11px] mt-0.5">
                ticket médio: {formatCurrency(stats.ticketMedio)}
              </p>
            )}
          </div>

          <div className="bg-surface-elevated border border-border rounded-xl px-3 py-2.5">
            <div className="flex items-center gap-1.5 mb-0.5">
              <CheckCircle className="w-3.5 h-3.5 text-success" />
              <span className="text-text-muted text-[11px] font-medium uppercase tracking-wide">Fechadas</span>
            </div>
            <p className="text-text-primary text-xl font-bold">{stats.fechadas}</p>
            {stats.totalItens > 0 && (
              <p className="text-text-muted text-[11px] mt-0.5">{stats.totalItens} itens</p>
            )}
          </div>

          <div className="bg-surface-elevated border border-border rounded-xl px-3 py-2.5">
            <div className="flex items-center gap-1.5 mb-0.5">
              <Clock className="w-3.5 h-3.5 text-warning" />
              <span className="text-text-muted text-[11px] font-medium uppercase tracking-wide">Abertas</span>
            </div>
            <p className="text-text-primary text-xl font-bold">{stats.abertas}</p>
          </div>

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
                    <div key={i} className="h-20 rounded-xl bg-surface-elevated border border-border shimmer-bg" />
                  ))}
                </div>
              ) : comandasFiltradas.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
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
                    const totalItens  = comanda.itens.reduce((a, it) => a + it.quantidade, 0);
                    const isSelected  = selected?.id === comanda.id;

                    return (
                      <div
                        key={comanda.id}
                        className={cn(
                          "rounded-xl border transition-all duration-150 animate-fade-in group overflow-hidden",
                          "hover:border-gold/20",
                          isSelected ? "bg-gold/5 border-gold/30" : "bg-surface-elevated border-border"
                        )}
                        style={{ animationDelay: `${Math.min(i * 15, 300)}ms` }}
                      >
                        {/* Linha principal — clicável para abrir detalhe */}
                        <button
                          onClick={() => setSelected(isSelected ? null : comanda)}
                          className="w-full text-left p-4 focus:outline-none"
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
                                  "{comanda.observacao}"
                                </p>
                              )}
                            </div>

                            {/* Total */}
                            <div className="text-right shrink-0">
                              <p className={cn(
                                "font-bold text-lg font-mono",
                                comanda.status === "fechada" ? "text-gold" : "text-text-primary"
                              )}>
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

                        {/* Barra de ações — aparece no hover ou quando selecionado */}
                        <div className={cn(
                          "flex items-center gap-2 px-4 pb-3 pt-0 transition-all",
                          "opacity-0 group-hover:opacity-100 h-0 group-hover:h-auto overflow-hidden",
                          isSelected && "opacity-100 h-auto"
                        )}>
                          {/* Botão reimprimir — apenas comandas fechadas têm itens para imprimir */}
                          {comanda.itens.length > 0 && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs gap-1.5 text-text-muted hover:text-text-primary hover:bg-surface-hover"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleReprint(comanda);
                              }}
                            >
                              <Printer className="w-3 h-3" />
                              Reimprimir
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </ScrollArea>
        </div>

        {/* ── Painel detalhe ── */}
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
