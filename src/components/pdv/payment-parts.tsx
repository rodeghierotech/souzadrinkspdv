"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatarCentavos, lerCentavos } from "@/hooks/use-caixa";
import type { ParcelaCheckout } from "@/lib/pdv-checkout";
import type { FormaPagamento } from "@/db/schema.postgres";
import { Plus, Trash2 } from "lucide-react";
import { adicionarParcelaComRestante, recalcularParcelaFinal, textoParcelaEmEdicao } from "./payment-parts-state";

const formas: { value: FormaPagamento; label: string }[] = [
  { value: "dinheiro", label: "Dinheiro" }, { value: "pix", label: "PIX" }, { value: "cartao", label: "Cartão" },
];
const valorFormatado = (valorCentavos: number) => (valorCentavos / 100).toFixed(2).replace(".", ",");

export function PaymentParts({ totalCentavos, parcelas, onChange, entregue, onEntregueChange }: {
  totalCentavos: number; parcelas: ParcelaCheckout[]; onChange: (parcelas: ParcelaCheckout[]) => void;
  entregue: string; onEntregueChange: (valor: string) => void;
}) {
  const [rascunhos, setRascunhos] = useState<Record<number, string>>({});
  const totalParcelas = parcelas.reduce((s, p) => s + p.valorCentavos, 0);
  const dinheiro = parcelas.filter((p) => p.formaPagamento === "dinheiro").reduce((s, p) => s + p.valorCentavos, 0);
  let troco: number | null = null;
  try { if (dinheiro && entregue) troco = lerCentavos(entregue) - dinheiro; } catch { troco = null; }

  const alterar = (indice: number, patch: Partial<ParcelaCheckout>) => {
    const atualizadas = parcelas.map((p, i) => i === indice ? { ...p, ...patch } : p);
    onChange(recalcularParcelaFinal(totalCentavos, atualizadas, indice));
  };
  const adicionar = () => onChange(adicionarParcelaComRestante(totalCentavos, parcelas));
  const remover = (indice: number) => {
    const atualizadas = parcelas.filter((_, i) => i !== indice);
    onChange(atualizadas.length > 1 ? recalcularParcelaFinal(totalCentavos, atualizadas, 0) : atualizadas);
  };
  return <div className="space-y-2">
    <div className="flex items-center justify-between"><p className="text-xs font-semibold text-text-secondary">Pagamento imediato</p><span className="text-xs text-text-muted">{formatarCentavos(totalCentavos)}</span></div>
    {parcelas.map((parcela, indice) => <div key={indice} className="flex flex-wrap gap-2 rounded-lg border border-border/70 p-2">
      <select value={parcela.formaPagamento} onChange={(e) => { const formaPagamento = e.target.value as FormaPagamento; alterar(indice, { formaPagamento, tipoCartao: formaPagamento === "cartao" ? parcela.tipoCartao : undefined }); }} className="h-9 min-w-32 rounded-lg border border-border bg-surface px-2 text-sm text-text-primary">
        {formas.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
      </select>
      {parcela.formaPagamento === "cartao" && <select aria-label={`Modalidade do cartão da parcela ${indice + 1}`} value={parcela.tipoCartao ?? ""} onChange={(e) => alterar(indice, { tipoCartao: e.target.value as "debito" | "credito" })} className="h-9 min-w-28 rounded-lg border border-border bg-surface px-2 text-sm text-text-primary"><option value="" disabled>Modalidade</option><option value="debito">Débito</option><option value="credito">Crédito</option></select>}
      <Input aria-label={`Valor da parcela ${indice + 1}`} className="h-9 min-w-28 flex-1" value={textoParcelaEmEdicao(rascunhos, indice, parcela.valorCentavos)} onFocus={(event) => event.currentTarget.select()} onChange={(event) => { const texto = event.target.value; setRascunhos((atuais) => ({ ...atuais, [indice]: texto })); try { alterar(indice, { valorCentavos: lerCentavos(texto) }); } catch {} }} onBlur={() => setRascunhos((atuais) => { const { [indice]: _, ...restantes } = atuais; return restantes; })} />
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Remover parcela" onClick={() => remover(indice)} disabled={parcelas.length === 1}><Trash2 className="w-4 h-4" /></Button>
    </div>)}
    <Button type="button" variant="outline" size="sm" onClick={adicionar}><Plus className="w-3.5 h-3.5 mr-1" />Adicionar parcela</Button>
    <p className={totalParcelas === totalCentavos ? "text-xs text-success" : "text-xs text-danger"}>Parcelas: {formatarCentavos(totalParcelas)} de {formatarCentavos(totalCentavos)}</p>
    {dinheiro > 0 && <div className="space-y-2"><label className="block text-xs font-medium text-text-muted">Valor entregue em dinheiro</label><Input className="h-14 w-full font-mono text-xl sm:max-w-xs" value={entregue} onChange={(e) => onEntregueChange(e.target.value)} placeholder={valorFormatado(dinheiro)} />{troco !== null && troco >= 0 && <div className="flex items-center justify-between rounded-lg border border-success/20 bg-success/5 px-3 py-2.5"><span className="text-sm font-medium text-success">Troco</span><strong className="font-mono text-3xl text-success">{formatarCentavos(troco)}</strong></div>}</div>}
  </div>;
}

