"use client";

import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lerCentavos } from "@/hooks/use-caixa";
import { useAtualizarDespesa, useCriarDespesa, type DespesaAPI } from "@/hooks/use-financeiro";

export function ExpenseForm({ editar, dataPadrao, aoTerminar }: { editar: DespesaAPI | null; dataPadrao: string; aoTerminar: () => void }) {
  const [descricao, setDescricao] = useState("");
  const [categoria, setCategoria] = useState("");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(dataPadrao);
  const criar = useCriarDespesa();
  const atualizar = useAtualizarDespesa();
  const pendente = criar.isPending || atualizar.isPending;
  useEffect(() => {
    setDescricao(editar?.descricao ?? ""); setCategoria(editar?.categoria ?? "");
    setValor(editar ? (editar.valorCentavos / 100).toFixed(2).replace(".", ",") : "");
    setData(editar?.data ?? dataPadrao);
  }, [editar, dataPadrao]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const input = { descricao, categoria, valorCentavos: lerCentavos(valor), data };
      if (editar) await atualizar.mutateAsync({ id: editar.id, ...input });
      else await criar.mutateAsync(input);
      toast.success(editar ? "Despesa atualizada" : "Despesa registrada");
      if (!editar) { setDescricao(""); setCategoria(""); setValor(""); }
      aoTerminar();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao salvar despesa"); }
  }
  return <form onSubmit={submit} className="rounded-xl border border-border bg-surface-elevated p-4 space-y-3">
    <h2 className="font-semibold text-sm">{editar ? "Editar despesa realizada" : "Registrar despesa realizada"}</h2>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2"><Input aria-label="Descrição da despesa" required maxLength={200} placeholder="Descrição" value={descricao} onChange={(e) => setDescricao(e.target.value)} /><Input aria-label="Categoria da despesa" required maxLength={100} placeholder="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} /><Input aria-label="Valor da despesa em reais" required inputMode="decimal" placeholder="Valor (R$)" value={valor} onChange={(e) => setValor(e.target.value)} /><Input aria-label="Data da despesa" required type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
    <div className="flex gap-2"><Button type="submit" size="sm" disabled={pendente}>{pendente ? "Salvando..." : editar ? "Salvar alterações" : "Registrar despesa"}</Button>{editar && <Button type="button" variant="outline" size="sm" disabled={pendente} onClick={aoTerminar}>Cancelar</Button>}</div>
  </form>;
}
