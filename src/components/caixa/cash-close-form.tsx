"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatarCentavos, lerCentavos, useFecharCaixa, type CaixaAtualAPI } from "@/hooks/use-caixa";

export function CashCloseForm({ caixa }: { caixa: NonNullable<CaixaAtualAPI> }) {
  const [contado, setContado] = useState("");
  const [observacao, setObservacao] = useState("");
  const [confirmacao, setConfirmacao] = useState<{ caixaId: number; dataOperacional: string; esperadoCentavos: number; contadoCentavos: number; observacao: string } | null>(null);
  const mutation = useFecharCaixa();
  function preparar(event: FormEvent) {
    event.preventDefault();
    try { setConfirmacao({ caixaId: caixa.sessao.id, dataOperacional: caixa.sessao.dataOperacional, esperadoCentavos: caixa.totais.valorEsperadoDinheiroCentavos, contadoCentavos: lerCentavos(contado), observacao }); }
    catch (error) { toast.error((error as Error).message); }
  }
  async function fechar() {
    if (!confirmacao) return;
    try { await mutation.mutateAsync({ caixaId: confirmacao.caixaId, valorContadoCentavos: confirmacao.contadoCentavos, observacao: confirmacao.observacao }); setConfirmacao(null); toast.success("Caixa fechado"); }
    catch (error) { setConfirmacao(null); toast.error(error instanceof Error ? error.message : "Erro ao fechar caixa"); }
  }
  return <><form onSubmit={preparar} className="rounded-xl border border-border bg-surface-elevated p-5 space-y-3 max-w-xl">
    <h2 className="font-semibold">Fechamento do caixa #{caixa.sessao.id} · {caixa.sessao.dataOperacional}</h2><p className="text-sm text-text-muted">Conte o dinheiro físico. Despesas e compras não são abatidas deste valor.</p>
    <p className="text-sm">Esperado: <strong>{formatarCentavos(caixa.totais.valorEsperadoDinheiroCentavos)}</strong></p>
    <label className="block text-sm space-y-1"><span>Valor contado em dinheiro (R$)</span><Input inputMode="decimal" required value={contado} onChange={(e) => setContado(e.target.value)} /></label>
    <label className="block text-sm space-y-1"><span>Observação (opcional)</span><Input maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} /></label>
    <Button type="submit" disabled={mutation.isPending}>Conferir fechamento</Button>
  </form>{confirmacao && <AlertDialog open onOpenChange={(open) => { if (!open && !mutation.isPending) setConfirmacao(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Confirmar fechamento do caixa #{confirmacao.caixaId}?</AlertDialogTitle><AlertDialogDescription>Data operacional {confirmacao.dataOperacional}. Após fechar, esta data não aceitará novas vendas ou recebimentos. Comandas pendentes continuarão abertas.</AlertDialogDescription></AlertDialogHeader><div className="text-sm space-y-1"><p>Esperado: {formatarCentavos(confirmacao.esperadoCentavos)}</p><p>Contado: {formatarCentavos(confirmacao.contadoCentavos)}</p><p>Diferença: {formatarCentavos(confirmacao.contadoCentavos - confirmacao.esperadoCentavos)}</p></div><AlertDialogFooter><AlertDialogCancel disabled={mutation.isPending}>Voltar</AlertDialogCancel><AlertDialogAction disabled={mutation.isPending} onClick={(event) => { event.preventDefault(); void fechar(); }}>Confirmar fechamento</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>}</>;
}
