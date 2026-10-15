"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { lerCentavos } from "@/hooks/use-caixa";
import { useAtualizarDespesa, useCriarDespesa, type DespesaAPI } from "@/hooks/use-financeiro";
import { adquirirTravaEnvioDespesa, liberarTravaEnvioDespesa, valoresIniciaisDespesa } from "./expense-form-state";

type ExpenseFormProps = { editar: DespesaAPI | null; dataPadrao: string; aoTerminar?: () => void; exibirTitulo?: boolean };

export function ExpenseForm({ editar, dataPadrao, aoTerminar, exibirTitulo = true }: ExpenseFormProps) {
  const [valores, setValores] = useState(() => valoresIniciaisDespesa(editar, dataPadrao));
  const travaEnvio = useRef(false);
  const criar = useCriarDespesa();
  const atualizar = useAtualizarDespesa();
  const pendente = criar.isPending || atualizar.isPending;
  useEffect(() => {
    if (editar) setValores(valoresIniciaisDespesa(editar, dataPadrao));
    else setValores((atuais) => ({ ...atuais, data: dataPadrao }));
  }, [editar, dataPadrao]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!adquirirTravaEnvioDespesa(travaEnvio)) return;
    try {
      const input = { descricao: valores.descricao, categoria: valores.categoria, valorCentavos: lerCentavos(valores.valor), data: valores.data };
      if (editar) await atualizar.mutateAsync({ id: editar.id, ...input });
      else await criar.mutateAsync(input);
      toast.success(editar ? "Despesa atualizada" : "Despesa registrada");
      if (aoTerminar) aoTerminar();
      else if (!editar) setValores((atuais) => ({ ...atuais, descricao: "", categoria: "", valor: "" }));
    } catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao salvar despesa"); }
    finally { liberarTravaEnvioDespesa(travaEnvio); }
  }
  return <form onSubmit={submit} className="rounded-xl border border-border bg-surface-elevated p-4 space-y-3">
    {exibirTitulo && <h2 className="font-semibold text-sm">{editar ? "Editar despesa realizada" : "Registrar despesa realizada"}</h2>}
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2"><Input aria-label="Descrição da despesa" required maxLength={200} placeholder="Descrição" value={valores.descricao} onChange={(e) => setValores((atuais) => ({ ...atuais, descricao: e.target.value }))} /><Input aria-label="Categoria da despesa" required maxLength={100} placeholder="Categoria" value={valores.categoria} onChange={(e) => setValores((atuais) => ({ ...atuais, categoria: e.target.value }))} /><Input aria-label="Valor da despesa em reais" required inputMode="decimal" placeholder="Valor (R$)" value={valores.valor} onChange={(e) => setValores((atuais) => ({ ...atuais, valor: e.target.value }))} /><Input aria-label="Data da despesa" required type="date" value={valores.data} onChange={(e) => setValores((atuais) => ({ ...atuais, data: e.target.value }))} /></div>
    <div className="flex gap-2"><Button type="submit" size="sm" disabled={pendente}>{pendente ? "Salvando..." : editar ? "Salvar alterações" : "Registrar despesa"}</Button>{editar && <Button type="button" variant="outline" size="sm" disabled={pendente} onClick={() => aoTerminar?.()}>Cancelar</Button>}</div>
  </form>;
}

export function ExpenseCreateDialog({ dataPadrao }: { dataPadrao: string }) {
  const [aberto, setAberto] = useState(false);
  return <>
    <Button type="button" onClick={() => setAberto(true)}>Registrar despesa</Button>
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogContent>
        <DialogHeader><DialogTitle>Registrar despesa realizada</DialogTitle></DialogHeader>
        {aberto && <ExpenseForm key={dataPadrao} editar={null} dataPadrao={dataPadrao} aoTerminar={() => setAberto(false)} exibirTitulo={false} />}
      </DialogContent>
    </Dialog>
  </>;
}

export function ExpenseEditDialog({ editar, dataPadrao, aoTerminar }: { editar: DespesaAPI | null; dataPadrao: string; aoTerminar: () => void }) {
  return <Dialog open={!!editar} onOpenChange={(aberto) => !aberto && aoTerminar()}>
    <DialogContent>
      <DialogHeader><DialogTitle>Editar despesa realizada</DialogTitle></DialogHeader>
      {editar && <ExpenseForm key={editar.id} editar={editar} dataPadrao={dataPadrao} aoTerminar={aoTerminar} exibirTitulo={false} />}
    </DialogContent>
  </Dialog>;
}
