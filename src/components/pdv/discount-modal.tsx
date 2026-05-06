"use client";

import { useState, useEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { calcDescontoPreview, type DescontoState, type TipoDesconto } from "@/hooks/use-vendas";
import { formatCurrency, cn } from "@/lib/utils";
import { Percent, DollarSign, Tag, AlertCircle, CheckCircle } from "lucide-react";

interface DiscountModalProps {
  open: boolean;
  subtotal: number;
  current: DescontoState | null;
  onApply: (desconto: DescontoState) => void;
  onRemove: () => void;
  onClose: () => void;
}

export function DiscountModal({
  open,
  subtotal,
  current,
  onApply,
  onRemove,
  onClose,
}: DiscountModalProps) {
  const [tipo, setTipo] = useState<TipoDesconto>(current?.tipo ?? "valor");
  const [valor, setValor] = useState<string>(current?.valor ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset ao abrir com estado atual
  useEffect(() => {
    if (open) {
      setTipo(current?.tipo ?? "valor");
      setValor(current?.valor ?? "");
      // Focar no input após animação do modal
      setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [open, current]);

  // Preview em tempo real
  const preview = calcDescontoPreview(subtotal, { tipo, valor });
  const rawNum = parseFloat(valor.replace(",", "."));
  const hasValue = !isNaN(rawNum) && rawNum > 0;

  // Validações
  const erroPercentual = tipo === "percentual" && hasValue && rawNum > 100;
  const erroMaiorQueTotal = tipo === "valor" && hasValue && rawNum > subtotal;
  const temErro = erroPercentual || erroMaiorQueTotal;

  const podeAplicar = hasValue && !temErro;

  const handleAplicar = () => {
    if (!podeAplicar) return;
    onApply({ tipo, valor });
    onClose();
  };

  const handleRemover = () => {
    onRemove();
    onClose();
  };

  const handleTipoChange = (novoTipo: TipoDesconto) => {
    setTipo(novoTipo);
    setValor(""); // limpar ao trocar tipo evita confusão
    inputRef.current?.focus();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-gold" />
            <span className="gold-text" style={{ fontFamily: "'Playfair Display', serif" }}>
              Aplicar Desconto
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Subtotal de referência */}
          <div className="flex items-center justify-between px-3 py-2.5 bg-surface rounded-lg border border-border">
            <span className="text-text-secondary text-sm">Subtotal</span>
            <span className="text-text-primary font-mono font-semibold">
              {formatCurrency(subtotal)}
            </span>
          </div>

          {/* Seletor de tipo */}
          <div>
            <p className="text-text-muted text-xs uppercase tracking-wide font-medium mb-2">
              Tipo de desconto
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => handleTipoChange("valor")}
                className={cn(
                  "flex items-center justify-center gap-2 py-3 rounded-xl border font-medium text-sm",
                  "transition-all duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-gold/40",
                  tipo === "valor"
                    ? "bg-gold/10 border-gold/40 text-gold"
                    : "border-border text-text-muted hover:border-gold/20 hover:text-text-secondary"
                )}
              >
                <DollarSign className="w-4 h-4" />
                Em Reais (R$)
              </button>
              <button
                onClick={() => handleTipoChange("percentual")}
                className={cn(
                  "flex items-center justify-center gap-2 py-3 rounded-xl border font-medium text-sm",
                  "transition-all duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-gold/40",
                  tipo === "percentual"
                    ? "bg-gold/10 border-gold/40 text-gold"
                    : "border-border text-text-muted hover:border-gold/20 hover:text-text-secondary"
                )}
              >
                <Percent className="w-4 h-4" />
                Percentual (%)
              </button>
            </div>
          </div>

          {/* Input de valor */}
          <div>
            <label className="block text-text-secondary text-sm mb-1.5">
              {tipo === "valor" ? "Valor do desconto (R$)" : "Percentual do desconto (%)"}
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm font-mono pointer-events-none">
                {tipo === "valor" ? "R$" : "%"}
              </span>
              <Input
                ref={inputRef}
                type="number"
                inputMode="decimal"
                min={0}
                max={tipo === "percentual" ? 100 : subtotal}
                step={tipo === "valor" ? "0.01" : "0.5"}
                className={cn(
                  "pl-10 h-11 font-mono text-base",
                  temErro && "border-danger/50 focus-visible:ring-danger/20 focus-visible:border-danger/60"
                )}
                placeholder={tipo === "valor" ? "0,00" : "0"}
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && podeAplicar && handleAplicar()}
              />
            </div>

            {/* Mensagem de erro */}
            {temErro && (
              <div className="flex items-center gap-1.5 mt-1.5 text-danger text-xs">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {erroPercentual && "Percentual não pode exceder 100%"}
                {erroMaiorQueTotal && `Desconto não pode exceder ${formatCurrency(subtotal)}`}
              </div>
            )}
          </div>

          {/* Preview do cálculo — só mostra quando tem valor válido */}
          {hasValue && !temErro && (
            <div className="space-y-1.5 bg-surface-elevated border border-border rounded-xl p-3 animate-fade-in">
              <div className="flex justify-between text-sm">
                <span className="text-text-secondary">Subtotal</span>
                <span className="text-text-primary font-mono">{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-danger">
                  Desconto
                  {tipo === "percentual" && (
                    <span className="text-[11px] ml-1 opacity-70">({rawNum}%)</span>
                  )}
                </span>
                <span className="text-danger font-mono">
                  -{formatCurrency(preview.valorDesconto)}
                </span>
              </div>
              <div className="border-t border-border/60 pt-1.5 flex justify-between font-semibold">
                <span className="text-text-primary">Total final</span>
                <span className="text-gold font-mono text-base">
                  {formatCurrency(preview.totalFinal)}
                </span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 pt-1">
          {/* Remover desconto (só se já havia um aplicado) */}
          {current && (
            <Button
              variant="destructive"
              onClick={handleRemover}
              className="mr-auto"
            >
              Remover
            </Button>
          )}

          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>

          <Button
            onClick={handleAplicar}
            disabled={!podeAplicar}
            className="gap-1.5"
          >
            <CheckCircle className="w-3.5 h-3.5" />
            Aplicar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
