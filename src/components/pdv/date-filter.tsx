"use client";

import { cn } from "@/lib/utils";
import { Calendar, X } from "lucide-react";

interface DateFilterProps {
  value: string; // "YYYY-MM-DD" ou ""
  onChange: (date: string) => void;
}

/**
 * Filtro de data simples usando <input type="date"> nativo.
 * Sem dependência externa — funciona em todos os browsers modernos.
 * Design consistente com o resto do sistema.
 */
export function DateFilter({ value, onChange }: DateFilterProps) {
  // Data de hoje no formato YYYY-MM-DD para o atributo max
  const today = new Date().toISOString().split("T")[0];

  return (
    <div className="flex items-center gap-1.5">
      <div className="relative flex items-center">
        <Calendar className="absolute left-2.5 w-3.5 h-3.5 text-text-muted pointer-events-none z-10" />
        <input
          type="date"
          value={value}
          max={today}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            "h-8 pl-8 pr-3 text-xs rounded-lg border transition-all duration-150",
            "bg-surface text-text-primary",
            "focus:outline-none focus:ring-1 focus:ring-gold/30 focus:border-gold/50",
            "[color-scheme:dark]", // força calendário nativo no modo escuro
            value
              ? "border-gold/40 bg-gold/5 text-gold"
              : "border-border text-text-secondary hover:border-gold/20"
          )}
          aria-label="Filtrar por data"
        />
      </div>

      {/* Botão limpar */}
      {value && (
        <button
          onClick={() => onChange("")}
          className={cn(
            "h-8 w-8 flex items-center justify-center rounded-lg border",
            "border-border text-text-muted",
            "hover:border-danger/30 hover:text-danger hover:bg-danger/5",
            "transition-all duration-150",
            "focus:outline-none focus-visible:ring-1 focus-visible:ring-gold/30"
          )}
          title="Remover filtro de data"
          aria-label="Limpar filtro de data"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
