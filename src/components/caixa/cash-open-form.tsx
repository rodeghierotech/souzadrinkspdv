"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lerCentavos, useAbrirCaixa } from "@/hooks/use-caixa";

export function CashOpenForm({ dataOperacional }: { dataOperacional: string }) {
  const [fundo, setFundo] = useState("0,00");
  const mutation = useAbrirCaixa();
  async function submit(event: FormEvent) {
    event.preventDefault();
    try { await mutation.mutateAsync(lerCentavos(fundo)); toast.success("Caixa aberto"); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao abrir caixa"); }
  }
  return <form onSubmit={submit} className="rounded-xl border border-border bg-surface-elevated p-5 space-y-4 max-w-lg">
    <div><h2 className="font-semibold">Abrir caixa de {dataOperacional}</h2><p className="text-sm text-text-muted">Informe o fundo inicial em dinheiro. Ele não conta como receita.</p></div>
    <label className="block text-sm space-y-1"><span>Fundo inicial (R$)</span><Input inputMode="decimal" required value={fundo} onChange={(e) => setFundo(e.target.value)} /></label>
    <Button disabled={mutation.isPending} type="submit">{mutation.isPending ? "Abrindo..." : "Abrir caixa"}</Button>
  </form>;
}
