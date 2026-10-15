"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PaymentParts } from "./payment-parts";
import { criarDivisaoIgual, validarDivisao, validarParcelas, type ParcelaCheckout, type ParteCheckout } from "@/lib/pdv-checkout";
import { formatarCentavos, lerCentavos } from "@/hooks/use-caixa";
import { gerarUuidSeguro } from "@/lib/browser-safe";
import type { ComandaAPI } from "@/types";
import { Plus, Trash2 } from "lucide-react";

export type SplitCheckoutDraft = { partes: ParteCheckout[]; parcelas: ParcelaCheckout[]; valorRecebidoDinheiroCentavos?: number };

function novaParte(id: string, valorCentavos: number): ParteCheckout { return { id, valorCentavos, destino: { tipo: "imediato", label: "Pagamento imediato" } }; }

export function SplitSaleModal({ open, totalCentavos, comandas, onClose, onSubmit, pending = false }: {
  open: boolean; totalCentavos: number; comandas: ComandaAPI[]; onClose: () => void; onSubmit: (draft: SplitCheckoutDraft) => void; pending?: boolean;
}) {
  const [partes, setPartes] = useState<ParteCheckout[]>([]);
  const [parcelas, setParcelas] = useState<ParcelaCheckout[]>([]);
  const [entregue, setEntregue] = useState("");
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const estavaAberto = useRef(false);
  useEffect(() => {
    if (!open) { estavaAberto.current = false; return; }
    if (totalCentavos <= 0) return;
    setPartes((atuais) => {
      const quantidade = estavaAberto.current && atuais.length ? Math.min(atuais.length, totalCentavos) : Math.min(2, totalCentavos);
      const valores = criarDivisaoIgual(totalCentavos, quantidade);
      return valores.map((valor, indice) => atuais[indice] ? { ...atuais[indice], valorCentavos: valor } : novaParte(`parte-${indice + 1}`, valor));
    });
    estavaAberto.current = true; setErro(null);
  }, [open, totalCentavos]);
  const imediato = useMemo(() => partes.filter((p) => p.destino.tipo === "imediato").reduce((s, p) => s + p.valorCentavos, 0), [partes]);
  const comandasFiltradas = useMemo(() => { const termo = busca.trim().toLocaleLowerCase("pt-BR"); return termo ? comandas.filter((c) => `${c.cliente?.nome || ""} ${c.identificador} ${c.cliente?.telefone || ""}`.toLocaleLowerCase("pt-BR").includes(termo)) : comandas; }, [busca, comandas]);
  useEffect(() => { if (!open) return; setParcelas(imediato ? [{ formaPagamento: "dinheiro", valorCentavos: imediato }] : []); setEntregue(imediato ? (imediato / 100).toFixed(2).replace(".", ",") : ""); }, [imediato, open]);

  const atualizarDestino = (indice: number, tipo: string) => setPartes((atuais) => atuais.map((p, i) => i !== indice ? p : {
    ...p, destino: tipo === "imediato" ? { tipo: "imediato", label: "Pagamento imediato" } : tipo === "novo" ? { tipo: "novo_cliente", label: "Nova comanda", nome: "", telefone: "", referencia: gerarUuidSeguro() } : { tipo: "comanda", label: comandas.find((c) => c.id === Number(tipo))?.cliente?.nome || comandas.find((c) => c.id === Number(tipo))?.identificador || "Comanda", comandaId: Number(tipo) }
  }));
  const concluir = () => { try { validarDivisao(totalCentavos, partes); const temDinheiro = parcelas.some((p) => p.formaPagamento === "dinheiro"); const valorEntregue = temDinheiro ? lerCentavos(entregue) : undefined; validarParcelas(imediato, parcelas, valorEntregue); setErro(null); onSubmit({ partes, parcelas, ...(valorEntregue !== undefined ? { valorRecebidoDinheiroCentavos: valorEntregue } : {}) }); } catch (e) { setErro(e instanceof Error ? e.message : "Confira a divisão."); } };

  return <Dialog open={open} onOpenChange={(v) => !v && onClose()}><DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
    <DialogHeader><DialogTitle>Dividir venda por clientes</DialogTitle><DialogDescription>O total de {formatarCentavos(totalCentavos)} será consumido uma única vez e dividido financeiramente entre os destinos.</DialogDescription></DialogHeader>
    <div className="space-y-3"><Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente/comanda existente" aria-label="Buscar cliente ou comanda existente" />{partes.map((parte, indice) => <div key={parte.id} className="rounded-xl border border-border bg-surface p-3 space-y-2">
      <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center"><span className="text-sm font-medium">Cliente {indice + 1}</span><Input key={`${parte.id}:${parte.valorCentavos}`} aria-label={`Valor do cliente ${indice + 1}`} defaultValue={(parte.valorCentavos / 100).toFixed(2).replace(".", ",")} onBlur={(e) => { try { const valorCentavos = lerCentavos(e.target.value); setPartes((a) => a.map((p, i) => i === indice ? { ...p, valorCentavos } : p)); } catch { setErro("Informe valores válidos em reais."); } }} />
      <Button variant="ghost" size="icon-sm" disabled={partes.length <= 1} onClick={() => setPartes((a) => a.filter((_, i) => i !== indice))}><Trash2 className="w-4 h-4" /></Button></div>
      <select className="w-full h-9 rounded-lg border border-border bg-surface px-3 text-sm text-text-primary" value={parte.destino.tipo === "imediato" ? "imediato" : parte.destino.tipo === "novo_cliente" ? "novo" : String(parte.destino.comandaId)} onChange={(e) => atualizarDestino(indice, e.target.value)}>
        <option value="imediato">Pagar agora</option><option value="novo">Criar novo cliente e comanda</option>{comandasFiltradas.map((c) => <option key={c.id} value={c.id}>Comanda: {c.cliente?.nome || c.identificador}</option>)}
      </select>
      {parte.destino.tipo === "novo_cliente" && <div className="grid sm:grid-cols-2 gap-2"><Input placeholder="Nome obrigatório" value={parte.destino.nome} onChange={(e) => setPartes((a) => a.map((p, i) => i === indice && p.destino.tipo === "novo_cliente" ? { ...p, destino: { ...p.destino, nome: e.target.value, label: e.target.value || "Nova comanda" } } : p))} /><Input placeholder="Telefone (opcional)" value={parte.destino.telefone || ""} onChange={(e) => setPartes((a) => a.map((p, i) => i === indice && p.destino.tipo === "novo_cliente" ? { ...p, destino: { ...p.destino, telefone: e.target.value } } : p))} /></div>}
    </div>)}
    <Button variant="outline" size="sm" onClick={() => setPartes((a) => [...a, novaParte(`parte-${gerarUuidSeguro()}`, 1)])}><Plus className="w-3.5 h-3.5 mr-1" />Adicionar cliente</Button>
    {imediato > 0 && <PaymentParts totalCentavos={imediato} parcelas={parcelas} onChange={setParcelas} entregue={entregue} onEntregueChange={setEntregue} />}
    {erro && <p role="alert" className="text-sm text-danger">{erro}</p>}</div>
    <DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button onClick={concluir} disabled={pending}>Finalizar divisão</Button></DialogFooter>
  </DialogContent></Dialog>;
}
