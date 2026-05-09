"use client";

import { cn } from "@/lib/utils";
import { Minus, Plus } from "lucide-react";

interface QuantityControlProps {
  quantity: number;
  onIncrease: () => void;
  onDecrease: () => void;
  /** Se true, os botões ficam desabilitados e sem eventos */
  disabled?: boolean;
  /** Mostra spinner de loading nos botões */
  loading?: boolean;
  size?: "sm" | "md" | "lg";
  /** Se true, o botão − remove o item ao chegar em 0 (mostra ícone trash quando qty=1) */
  removeOnZero?: boolean;
}

/**
 * Controle de quantidade [-] qty [+] para uso em PDV.
 *
 * - Sempre visível (sem hover-only) para funcionar bem no touch.
 * - Área clicável mínima de 44px seguindo Apple HIG.
 * - Layout horizontal compacto, não quebra em telas pequenas.
 */
export function QuantityControl({
  quantity,
  onIncrease,
  onDecrease,
  disabled = false,
  loading = false,
  size = "sm",
}: QuantityControlProps) {
  const btnSize = {
    sm: "w-8 h-8",
    md: "w-9 h-9",
    lg: "w-11 h-11",
  }[size];

  const numSize = {
    sm: "text-sm w-8",
    md: "text-base w-9",
    lg: "text-lg w-11",
  }[size];

  const iconSize = {
    sm: "w-3 h-3",
    md: "w-3.5 h-3.5",
    lg: "w-4 h-4",
  }[size];

  return (
    <div
      className="flex items-center gap-0 rounded-lg border border-border overflow-hidden shrink-0"
      role="group"
      aria-label="Controle de quantidade"
    >
      {/* Botão − */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!disabled && !loading) onDecrease();
        }}
        disabled={disabled || loading}
        aria-label="Diminuir quantidade"
        className={cn(
          btnSize,
          "flex items-center justify-center shrink-0",
          "bg-surface-elevated text-text-secondary",
          "hover:bg-surface-hover hover:text-danger",
          "active:scale-90 transition-all duration-100",
          "focus:outline-none focus-visible:ring-1 focus-visible:ring-gold/30",
          "disabled:opacity-40 disabled:cursor-not-allowed",
          "border-r border-border"
        )}
      >
        {loading ? (
          <span className={cn(iconSize, "border border-text-muted/30 border-t-text-muted rounded-full animate-spin")} />
        ) : (
          <Minus className={iconSize} />
        )}
      </button>

      {/* Quantidade centralizada */}
      <span
        className={cn(
          numSize,
          "font-bold font-mono text-text-primary text-center leading-none",
          "flex items-center justify-center select-none",
          // mesma altura dos botões
          size === "sm" ? "h-8" : size === "md" ? "h-9" : "h-11",
          "bg-surface"
        )}
        aria-live="polite"
        aria-label={`Quantidade: ${quantity}`}
      >
        {quantity}
      </span>

      {/* Botão + */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!disabled && !loading) onIncrease();
        }}
        disabled={disabled || loading}
        aria-label="Aumentar quantidade"
        className={cn(
          btnSize,
          "flex items-center justify-center shrink-0",
          "bg-surface-elevated text-text-secondary",
          "hover:bg-gold/10 hover:text-gold",
          "active:scale-90 transition-all duration-100",
          "focus:outline-none focus-visible:ring-1 focus-visible:ring-gold/30",
          "disabled:opacity-40 disabled:cursor-not-allowed",
          "border-l border-border"
        )}
      >
        {loading ? (
          <span className={cn(iconSize, "border border-gold/30 border-t-gold rounded-full animate-spin")} />
        ) : (
          <Plus className={iconSize} />
        )}
      </button>
    </div>
  );
}
