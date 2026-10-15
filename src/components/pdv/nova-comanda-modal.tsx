"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreateComanda } from "@/hooks/use-comandas";
import { toast } from "sonner";
import type { ComandaAPI } from "@/types";

interface NovaComandaModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: (comanda: ComandaAPI) => void;
}

export function NovaComandaModal({
  open,
  onClose,
  onSuccess,
}: NovaComandaModalProps) {
  const [identificador, setIdentificador] = useState("");
  const [telefone, setTelefone] = useState("");
  const createMutation = useCreateComanda();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identificador.trim()) {
      toast.error("Informe um identificador para a comanda");
      return;
    }

    try {
      const comanda = await createMutation.mutateAsync({
        identificador: identificador.trim(),
        telefone: telefone.trim() || undefined,
      });
      toast.success(`Comanda de ${identificador.trim()} aberta!`);
      onSuccess?.(comanda);
      setIdentificador("");
      setTelefone("");
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao criar comanda");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          setIdentificador("");
          setTelefone("");
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle
            className="gold-text"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Nova Comanda
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="identificador">Nome do cliente ou identificação *</Label>
            <Input
              id="identificador"
              placeholder="Ex: João, Mesa 5 ou Pedido 42"
              value={identificador}
              onChange={(e) => setIdentificador(e.target.value)}
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="telefone">Telefone <span className="text-text-muted">(opcional)</span></Label>
            <Input
              id="telefone"
              type="tel"
              inputMode="tel"
              placeholder="Ex: (11) 99999-9999"
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
            />
          </div>

          <DialogFooter className="gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? (
                <span className="w-4 h-4 border-2 border-background/30 border-t-background rounded-full animate-spin" />
              ) : null}
              Abrir comanda
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
