"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRegistrarAjuste } from "@/hooks/use-estoque";
import type { SaldoProduto } from "@/hooks/use-estoque";
import type { TipoSaldoEstoque } from "@/types";

export function StockAdjustmentForm({ produtos }: { produtos: SaldoProduto[] }) {
  const [produtoId, setProdutoId] = useState(0);
  const [tipoSaldo, setTipoSaldo] = useState<TipoSaldoEstoque>("unidades_fechadas");
  const [quantidadeBase, setQuantidadeBase] = useState(0);
  const [motivo, setMotivo] = useState("");
  const mutation = useRegistrarAjuste();
  const produto = produtos.find((p) => p.id === produtoId);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await mutation.mutateAsync({ produtoId, tipoSaldo, quantidadeBase, motivo });
      toast.success("Ajuste registrado"); setQuantidadeBase(0); setMotivo("");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Erro no ajuste"); }
  };
  return <form onSubmit={submit} className="rounded-xl border border-border bg-surface-elevated p-4 space-y-3">
    <h2 className="font-semibold text-sm">Ajuste manual</h2>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <select aria-label="Produto do ajuste" required className="h-9 rounded-md border border-border bg-surface px-2 text-sm" value={produtoId || ""} onChange={(e) => { setProdutoId(Number(e.target.value)); setTipoSaldo("unidades_fechadas"); }}><option value="">Produto</option>{produtos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
      <select aria-label="Tipo de saldo" className="h-9 rounded-md border border-border bg-surface px-2 text-sm" value={tipoSaldo} onChange={(e) => setTipoSaldo(e.target.value as TipoSaldoEstoque)}><option value="unidades_fechadas">Unidades fechadas</option>{produto?.tipoEstoque === "liquido" && <option value="volume_aberto_ml">Volume aberto (ml)</option>}</select>
      <Input aria-label="Variação do ajuste" type="number" required step="1" value={quantidadeBase} onChange={(e) => setQuantidadeBase(Number(e.target.value))} />
      <Input aria-label="Motivo do ajuste" required placeholder="Motivo obrigatório" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
    </div>
    <p className="text-xs text-text-muted">Use valor positivo para acrescentar e negativo para retirar.</p>
    <Button type="submit" size="sm" disabled={mutation.isPending || !produtoId || !quantidadeBase || !motivo.trim()}>Registrar ajuste</Button>
  </form>;
}
