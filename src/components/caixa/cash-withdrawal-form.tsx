"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Banknote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatarCentavos, lerCentavos, useRegistrarSangria, type CaixaAtualAPI } from "@/hooks/use-caixa";
import type { ReceiptDocument } from "@/lib/receipts";

export function CashWithdrawalForm({ caixa, onReceipt }: { caixa: NonNullable<CaixaAtualAPI>; onReceipt: (receipt: ReceiptDocument) => void }) {
  const [valor, setValor] = useState("");
  const [motivo, setMotivo] = useState("");
  const mutation = useRegistrarSangria();
  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const valorCentavos = lerCentavos(valor);
      const result = await mutation.mutateAsync({ caixaId: caixa.sessao.id, valorCentavos, motivo });
      if (!result) throw new Error("Não foi possível atualizar o caixa após a sangria.");
      setValor(""); setMotivo("");
      onReceipt({ kind: "sangria_caixa", title: "Sangria de caixa", identifier: `Caixa #${caixa.sessao.id} · ${caixa.sessao.dataOperacional}`, issuedAt: new Date().toISOString(), totalCentavos: valorCentavos, items: [{ label: "Valor retirado", valueCentavos: valorCentavos }], payments: [], details: [{ label: "Motivo", value: motivo.trim() }, { label: "Dinheiro restante", value: formatarCentavos(result.totais.dinheiroFisicoEsperadoCentavos) }], note: "Sangria não altera vendas nem o resultado financeiro." });
      toast.success("Sangria registrada");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao registrar sangria"); }
  }
  return <form onSubmit={submit} className="rounded-xl border border-border bg-surface-elevated p-5 space-y-4"><div className="flex items-start gap-3"><Banknote className="mt-0.5 size-5 text-gold" /><div><h2 className="font-semibold">Sangria de caixa</h2><p className="text-sm text-text-muted">Registre a retirada de dinheiro durante o expediente.</p></div></div><p className="rounded-lg border border-border bg-surface p-3 text-sm">Dinheiro físico disponível: <strong>{formatarCentavos(caixa.totais.dinheiroFisicoEsperadoCentavos)}</strong></p><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1"><span className="text-sm font-medium">Valor retirado (R$)</span><Input inputMode="decimal" required value={valor} onChange={(event) => setValor(event.target.value)} placeholder="0,00" /></label><label className="space-y-1"><span className="text-sm font-medium">Motivo</span><Input required value={motivo} onChange={(event) => setMotivo(event.target.value)} placeholder="Ex.: retirada para cofre" /></label></div><Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "Registrando..." : "Registrar sangria"}</Button></form>;
}
