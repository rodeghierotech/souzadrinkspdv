"use client";

import { ArrowRight, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";

interface ComandaOperationBarProps {
  quantidadeItens: number;
  valorParcial: number;
  disabled?: boolean;
  onReview: () => void;
}

export function ComandaOperationBar({
  quantidadeItens,
  valorParcial,
  disabled = false,
  onReview,
}: ComandaOperationBarProps) {
  return (
    <footer className="shrink-0 border-t border-border bg-surface px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-gold/20 bg-gold/10 text-gold">
            <ShoppingCart className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-text-muted">{quantidadeItens} {quantidadeItens === 1 ? "item" : "itens"}</p>
            <p className="truncate font-mono text-base font-bold text-gold">{formatCurrency(valorParcial)}</p>
          </div>
        </div>
        <Button className="shrink-0" size="lg" disabled={disabled} onClick={onReview}>
          Revisar comanda
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </footer>
  );
}
