"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatarCentavos, useFecharCaixa, type CaixaAtualAPI } from "@/hooks/use-caixa";
import type { ReceiptDocument } from "@/lib/receipts";

function closingReceipt(caixa: NonNullable<CaixaAtualAPI>): ReceiptDocument {
  const esperado = caixa.sessao.valorEsperadoDinheiroCentavos ?? caixa.sessao.fundoInicialCentavos + caixa.totais.totalDinheiroCentavos;
  const restante = caixa.sessao.valorContadoCentavos ?? esperado;
  const retirado = esperado - restante;
  return { kind: "fechamento_caixa", title: "Fechamento de caixa", identifier: `Caixa #${caixa.sessao.id} · ${caixa.sessao.dataOperacional}`, issuedAt: caixa.sessao.fechadaAt || new Date().toISOString(), totalCentavos: caixa.totais.totalRecebidoCentavos, items: [{ label: "Vendido na sessão", valueCentavos: caixa.totais.totalVendidoCentavos }, { label: "Recebido na sessão", valueCentavos: caixa.totais.totalRecebidoCentavos }, { label: "Pendente da sessão", valueCentavos: caixa.totais.totalPendenteSessaoCentavos }], payments: [{ label: "Dinheiro", valueCentavos: caixa.totais.totalDinheiroCentavos }, { label: "Pix", valueCentavos: caixa.totais.totalPixCentavos }, { label: "Cartão", valueCentavos: caixa.totais.totalCartaoCentavos }], details: [{ label: "Valor retirado", value: formatarCentavos(retirado) }, { label: "Fica no caixa", value: formatarCentavos(restante) }, ...(caixa.totais.comandasPendentes ? [{ label: "Comandas pendentes", value: String(caixa.totais.comandasPendentes) }] : [])] };
}

function lerRetiradaEmCentavos(valor: string) {
  if (!/^\d+$/.test(valor.trim())) throw new Error("Informe a retirada em reais inteiros, como 250.");
  const centavos = Number(valor) * 100;
  if (!Number.isSafeInteger(centavos)) throw new Error("Valor acima do limite permitido.");
  return centavos;
}

export function CashCloseForm({ caixa, onReceipt }: { caixa: NonNullable<CaixaAtualAPI>; onReceipt: (receipt: ReceiptDocument) => void }) {
  const [confirming, setConfirming] = useState(false);
  const [retirada, setRetirada] = useState("0");
  const mutation = useFecharCaixa();
  const esperado = caixa.totais.dinheiroFisicoEsperadoCentavos;
  let retiradaCentavos = 0;
  let retiradaValida = true;
  try { retiradaCentavos = lerRetiradaEmCentavos(retirada); } catch { retiradaValida = false; }
  const ficaNoCaixa = esperado - retiradaCentavos;
  async function closeCash() { try { const valorRetiradoCentavos = lerRetiradaEmCentavos(retirada); const result = await mutation.mutateAsync({ caixaId: caixa.sessao.id, valorRetiradoCentavos }); if (!result) throw new Error("Não foi possível carregar o fechamento."); setConfirming(false); onReceipt(closingReceipt(result)); toast.success("Caixa fechado"); } catch (error) { setConfirming(false); toast.error(error instanceof Error ? error.message : "Erro ao fechar caixa"); } }
  return <><section className="rounded-xl border border-border bg-surface-elevated p-5 space-y-4"><div><h2 className="font-semibold">Fechamento do caixa</h2><p className="text-sm text-text-muted">Informe o total retirado em notas grandes. Valores de comandas pendentes continuarão em aberto.</p></div><div className="grid sm:grid-cols-3 gap-3 text-sm"><div><span className="text-text-muted">Vendido</span><strong className="block text-lg">{formatarCentavos(caixa.totais.totalVendidoCentavos)}</strong></div><div><span className="text-text-muted">Recebido</span><strong className="block text-lg">{formatarCentavos(caixa.totais.totalRecebidoCentavos)}</strong></div><div><span className="text-text-muted">Dinheiro esperado</span><strong className="block text-lg">{formatarCentavos(esperado)}</strong></div></div><label className="block max-w-xs space-y-1"><span className="text-sm font-medium">Valor retirado (R$)</span><Input inputMode="numeric" type="number" min="0" step="1" value={retirada} onChange={(event) => setRetirada(event.target.value)} /><span className="text-xs text-text-muted">Use um valor inteiro, como 250.</span></label>{!retiradaValida && <p className="text-sm text-danger">Informe a retirada em reais inteiros.</p>}<p className={`rounded-lg border p-3 text-sm ${ficaNoCaixa < 0 ? "border-danger/30 bg-danger/10 text-danger" : "border-border bg-surface"}`}>Depois da retirada, fica no caixa: <strong>{formatarCentavos(ficaNoCaixa)}</strong></p>{caixa.totais.comandasPendentes > 0 && <p className="flex gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning"><AlertTriangle className="w-4 h-4 shrink-0" />{caixa.totais.comandasPendentes} comanda(s) continuarão pendentes após o fechamento.</p>}<Button onClick={() => setConfirming(true)} disabled={mutation.isPending || !retiradaValida || ficaNoCaixa < 0}>Fechar caixa</Button></section><AlertDialog open={confirming} onOpenChange={(open) => !mutation.isPending && setConfirming(open)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Confirmar fechamento do caixa?</AlertDialogTitle><AlertDialogDescription>Depois de fechado, o caixa de {caixa.sessao.dataOperacional} não aceitará novas vendas ou recebimentos.</AlertDialogDescription></AlertDialogHeader><div className="text-sm space-y-1"><p>Dinheiro esperado: {formatarCentavos(esperado)}</p><p>Valor retirado: {formatarCentavos(retiradaCentavos)}</p><p className="font-medium">Fica no caixa: {formatarCentavos(ficaNoCaixa)}</p></div><AlertDialogFooter><AlertDialogCancel disabled={mutation.isPending}>Voltar</AlertDialogCancel><AlertDialogAction disabled={mutation.isPending} onClick={(event) => { event.preventDefault(); void closeCash(); }}>{mutation.isPending ? "Fechando..." : "Confirmar fechamento"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>;
}
