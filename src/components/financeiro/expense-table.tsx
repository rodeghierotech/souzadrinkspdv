"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { formatarCentavos } from "@/hooks/use-caixa";
import { useExcluirDespesa, type DespesaAPI } from "@/hooks/use-financeiro";
import { adquirirTravaEnvioDespesa, liberarTravaEnvioDespesa } from "./expense-form-state";

export function ExpenseTable({ despesas, editar }: { despesas: DespesaAPI[]; editar: (despesa: DespesaAPI) => void }) {
  const [excluirAlvo, setExcluirAlvo] = useState<DespesaAPI | null>(null);
  const travaEnvio = useRef(false);
  const excluir = useExcluirDespesa();
  async function remover() {
    if (!excluirAlvo || !adquirirTravaEnvioDespesa(travaEnvio)) return;
    try { await excluir.mutateAsync(excluirAlvo.id); toast.success("Despesa excluída"); setExcluirAlvo(null); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao excluir despesa"); }
    finally { liberarTravaEnvioDespesa(travaEnvio); }
  }
  return <>
    <section className="space-y-2"><h2 className="font-semibold text-sm">Despesas do mês</h2><div className="overflow-x-auto rounded-xl border border-border bg-surface-elevated"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs text-text-muted"><th className="p-3">Data</th><th className="p-3">Descrição</th><th className="p-3">Categoria</th><th className="p-3 text-right">Valor</th><th className="p-3 text-right">Ações</th></tr></thead><tbody className="divide-y divide-border">{despesas.map((despesa) => <tr key={despesa.id}><td className="p-3">{despesa.data}</td><td className="p-3">{despesa.descricao}</td><td className="p-3">{despesa.categoria}</td><td className="p-3 text-right">{formatarCentavos(despesa.valorCentavos)}</td><td className="p-3 text-right whitespace-nowrap"><Button type="button" size="sm" variant="ghost" onClick={() => editar(despesa)}>Editar</Button><Button type="button" size="sm" variant="ghost" disabled={excluir.isPending} onClick={() => setExcluirAlvo(despesa)}>Excluir</Button></td></tr>)}</tbody></table>{!despesas.length && <p className="p-5 text-center text-sm text-text-muted">Nenhuma despesa registrada neste mês.</p>}</div></section>
    <AlertDialog open={!!excluirAlvo} onOpenChange={(aberto) => { if (!aberto && !excluir.isPending) setExcluirAlvo(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir despesa?</AlertDialogTitle>
          <AlertDialogDescription>Deseja excluir a despesa "{excluirAlvo?.descricao}"? Esta ação não pode ser desfeita.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={excluir.isPending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction disabled={excluir.isPending} onClick={(event) => { event.preventDefault(); void remover(); }}>
            {excluir.isPending ? "Excluindo..." : "Excluir despesa"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}
