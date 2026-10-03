"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatarCentavos, lerCentavos } from "@/hooks/use-caixa";
import type { ParcelaCheckout } from "@/lib/pdv-checkout";
import type { FormaPagamento } from "@/db/schema";
import { Plus, Trash2 } from "lucide-react";

const formas: { value: FormaPagamento; label: string }[] = [
  { value: "dinheiro", label: "Dinheiro" }, { value: "pix", label: "PIX" }, { value: "cartao", label: "Cartão" },
];

export function PaymentParts({ totalCentavos, parcelas, onChange, entregue, onEntregueChange }: {
  totalCentavos: number; parcelas: ParcelaCheckout[]; onChange: (parcelas: ParcelaCheckout[]) => void;
  entregue: string; onEntregueChange: (valor: string) => void;
}) {
  const totalParcelas = parcelas.reduce((s, p) => s + p.valorCentavos, 0);
  const dinheiro = parcelas.filter((p) => p.formaPagamento === "dinheiro").reduce((s, p) => s + p.valorCentavos, 0);
  let troco: number | null = null;
  try { if (dinheiro && entregue) troco = lerCentavos(entregue) - dinheiro; } catch { troco = null; }

  const alterar = (indice: number, patch: Partial<ParcelaCheckout>) => onChange(parcelas.map((p, i) => i === indice ? { ...p, ...patch } : p));
  return <div className="space-y-2">
    <div className="flex items-center justify-between"><p className="text-xs font-semibold text-text-secondary">Pagamento imediato</p><span className="text-xs text-text-muted">{formatarCentavos(totalCentavos)}</span></div>
    {parcelas.map((parcela, indice) => <div key={`${indice}:${parcela.valorCentavos}`} className="grid grid-cols-[1fr_1fr_auto] gap-2">
      <select value={parcela.formaPagamento} onChange={(e) => alterar(indice, { formaPagamento: e.target.value as FormaPagamento })} className="h-9 rounded-lg border border-border bg-surface px-2 text-sm text-text-primary">
        {formas.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
      </select>
      <Input aria-label={`Valor da parcela ${indice + 1}`} defaultValue={(parcela.valorCentavos / 100).toFixed(2).replace(".", ",")} onBlur={(e) => { try { alterar(indice, { valorCentavos: lerCentavos(e.target.value) }); } catch { alterar(indice, { valorCentavos: 0 }); } }} />
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Remover parcela" onClick={() => onChange(parcelas.filter((_, i) => i !== indice))}><Trash2 className="w-4 h-4" /></Button>
    </div>)}
    <Button type="button" variant="outline" size="sm" onClick={() => onChange([...parcelas, { formaPagamento: "pix", valorCentavos: Math.max(1, totalCentavos - totalParcelas) }])}><Plus className="w-3.5 h-3.5 mr-1" />Adicionar parcela</Button>
    <p className={totalParcelas === totalCentavos ? "text-xs text-success" : "text-xs text-danger"}>Parcelas: {formatarCentavos(totalParcelas)} de {formatarCentavos(totalCentavos)}</p>
    {dinheiro > 0 && <div><label className="text-xs text-text-muted">Valor entregue em dinheiro</label><Input value={entregue} onChange={(e) => onEntregueChange(e.target.value)} placeholder={(dinheiro / 100).toFixed(2).replace(".", ",")} />{troco !== null && troco >= 0 && <p className="text-xs text-success mt-1">Troco: {formatarCentavos(troco)}</p>}</div>}
  </div>;
}

