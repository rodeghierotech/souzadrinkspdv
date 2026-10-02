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
  const [confirmando, setConfirmando] = useState(false);
  const [valorValidado, setValorValidado] = useState(0);
  const mutation = useFecharCaixa();
  function preparar(event: FormEvent) {
    event.preventDefault();
    try { setValorValidado(lerCentavos(contado)); setConfirmando(true); }
    catch (error) { toast.error((error as Error).message); }
  }
  async function fechar() {
    try { await mutation.mutateAsync({ valorContadoCentavos: valorValidado, observacao }); setConfirmando(false); toast.success("Caixa fechado"); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao fechar caixa"); }
  }
  return <><form onSubmit={preparar} className="rounded-xl border border-border bg-surface-elevated p-5 space-y-3 max-w-xl">
    <h2 className="font-semibold">Fechamento</h2><p className="text-sm text-text-muted">Conte o dinheiro físico. Despesas e compras não são abatidas deste valor.</p>
    <p className="text-sm">Esperado: <strong>{formatarCentavos(caixa.totais.valorEsperadoDinheiroCentavos)}</strong></p>
    <label className="block text-sm space-y-1"><span>Valor contado em dinheiro (R$)</span><Input inputMode="decimal" required value={contado} onChange={(e) => setContado(e.target.value)} /></label>
    <label className="block text-sm space-y-1"><span>Observação (opcional)</span><Input maxLength={1000} value={observacao} onChange={(e) => setObservacao(e.target.value)} /></label>
    <Button type="submit" disabled={mutation.isPending}>Conferir fechamento</Button>
  </form><AlertDialog open={confirmando} onOpenChange={setConfirmando}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Confirmar fechamento do caixa?</AlertDialogTitle><AlertDialogDescription>Após fechar, esta data não aceitará novas vendas ou recebimentos. Comandas pendentes continuarão abertas.</AlertDialogDescription></AlertDialogHeader><div className="text-sm space-y-1"><p>Esperado: {formatarCentavos(caixa.totais.valorEsperadoDinheiroCentavos)}</p><p>Contado: {formatarCentavos(valorValidado)}</p><p>Diferença: {formatarCentavos(valorValidado - caixa.totais.valorEsperadoDinheiroCentavos)}</p></div><AlertDialogFooter><AlertDialogCancel disabled={mutation.isPending}>Voltar</AlertDialogCancel><AlertDialogAction disabled={mutation.isPending} onClick={(event) => { event.preventDefault(); void fechar(); }}>Confirmar fechamento</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>;
}
