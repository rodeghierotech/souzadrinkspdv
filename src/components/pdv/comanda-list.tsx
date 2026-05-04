"use client";

import { cn, formatCurrency, formatDateRelative } from "@/lib/utils";
import type { ComandaAPI } from "@/types";
import { Wine, ShoppingBag, Clock, Plus } from "lucide-react";

interface ComandaListProps {
  comandas: ComandaAPI[];
  selectedId: number | null;
  onSelect: (comanda: ComandaAPI) => void;
  isLoading?: boolean;
  onNew: () => void;
}

export function ComandaList({
  comandas,
  selectedId,
  onSelect,
  isLoading,
  onNew,
}: ComandaListProps) {
  if (isLoading) {
    return (
      <div className="p-3 space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-[88px] rounded-xl bg-surface-elevated border border-border shimmer-bg"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* ── Botão Nova Comanda — grande, fixo no topo da lista ── */}
      <div className="p-3 shrink-0">
        <button
          onClick={onNew}
          className={cn(
            "w-full flex items-center justify-center gap-2.5",
            "py-3.5 rounded-xl border-2 border-dashed transition-all duration-150",
            "text-sm font-semibold",
            "border-gold/30 text-gold bg-gold/5",
            "hover:bg-gold/10 hover:border-gold/50 hover:shadow-gold-sm",
            "active:scale-[0.98]",
            "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
          )}
        >
          <div className="w-7 h-7 rounded-lg bg-gold/20 flex items-center justify-center shrink-0">
            <Plus className="w-4 h-4 text-gold" />
          </div>
          Nova Comanda
        </button>
      </div>

      {/* ── Lista de comandas ── */}
      {comandas.length === 0 ? (
        <div className="flex flex-col items-center justify-center flex-1 py-10 text-center px-4">
          <div className="w-12 h-12 rounded-full bg-gold/5 border border-gold/10 flex items-center justify-center mb-3">
            <Wine className="w-6 h-6 text-gold/30" />
          </div>
          <p className="text-text-muted text-sm">Nenhuma comanda aberta</p>
          <p className="text-text-muted text-xs mt-1 opacity-60">
            Use o botão acima para começar
          </p>
        </div>
      ) : (
        <div className="px-3 pb-3 space-y-2 overflow-y-auto flex-1">
          {comandas.map((comanda) => {
            const isSelected = comanda.id === selectedId;
            const totalQtd = comanda.itens.reduce((a, i) => a + i.quantidade, 0);

            return (
              <button
                key={comanda.id}
                onClick={() => onSelect(comanda)}
                className={cn(
                  "w-full text-left p-3.5 rounded-xl border transition-all duration-150",
                  "hover:scale-[1.01] active:scale-[0.99]",
                  "focus:outline-none focus-visible:ring-1 focus-visible:ring-gold/40",
                  isSelected
                    ? "bg-gold/8 border-gold/40 shadow-gold-sm"
                    : "bg-surface-elevated border-border hover:border-gold/20"
                )}
              >
                {/* Nome + indicador */}
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span
                    className={cn(
                      "font-bold text-base truncate",
                      isSelected ? "gold-text" : "text-text-primary"
                    )}
                    style={{ fontFamily: "'Playfair Display', serif" }}
                  >
                    {comanda.identificador}
                  </span>
                  <span
                    className={cn(
                      "w-2 h-2 rounded-full shrink-0 mt-0.5",
                      isSelected ? "bg-gold animate-pulse" : "bg-success"
                    )}
                  />
                </div>

                {comanda.observacao && (
                  <p className="text-text-muted text-[11px] italic truncate mb-1.5">
                    {comanda.observacao}
                  </p>
                )}

                {/* Stats */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[11px] text-text-muted">
                    <span className="flex items-center gap-0.5">
                      <ShoppingBag className="w-3 h-3" />
                      {totalQtd} {totalQtd === 1 ? "item" : "itens"}
                    </span>
                    <span className="flex items-center gap-0.5">
                      <Clock className="w-3 h-3" />
                      {formatDateRelative(comanda.createdAt)}
                    </span>
                  </div>
                  <span
                    className={cn(
                      "font-bold font-mono text-sm",
                      isSelected ? "text-gold" : "text-text-primary"
                    )}
                  >
                    {formatCurrency(comanda.total)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
