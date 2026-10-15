"use client";

import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useRegistrarAjuste, type SaldoProduto } from "@/hooks/use-estoque";
import type { TipoSaldoEstoque } from "@/types";

export function StockAdjustmentForm({ produtos, initialProdutoId = 0, onSuccess }: { produtos: SaldoProduto[]; initialProdutoId?: number; onSuccess?: () => void }) {
  const [produtoId, setProdutoId] = useState(initialProdutoId);
  const [tipoSaldo, setTipoSaldo] = useState<TipoSaldoEstoque>("unidades_fechadas");
  const [modo, setModo] = useState<"ajuste" | "contagem">("ajuste");
  const [quantidade, setQuantidade] = useState("");
  const [motivo, setMotivo] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const enviando = useRef(false);
  const mutation = useRegistrarAjuste();
  const produto = produtos.find((p) => p.id === produtoId);
  const saldo = tipoSaldo === "volume_aberto_ml" ? produto?.volumeAbertoMl : produto?.unidadesFechadas;
  const quantidadeNumero = Number(quantidade);
  const valido = !!produto && quantidade.trim() !== "" && Number.isSafeInteger(quantidadeNumero) && (modo === "contagem" ? quantidadeNumero >= 0 : quantidadeNumero !== 0) && !!motivo.trim();
  const registrar = async () => {
    if (!valido || enviando.current) return;
    enviando.current = true;
    try {
      const resultado = await mutation.mutateAsync({ produtoId, tipoSaldo, modo, ...(modo === "contagem" ? { quantidadeContada: quantidadeNumero } : { quantidadeBase: quantidadeNumero }), motivo });
      toast.success(resultado === null ? "Contagem confere com o saldo; nenhum ajuste necessário" : "Ajuste registrado");
      setQuantidade(""); setMotivo(""); setConfirmando(false); onSuccess?.();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Erro no ajuste"); }
    finally { enviando.current = false; }
  };
  const submit = (event: FormEvent) => { event.preventDefault(); if (valido) setConfirmando(true); };
  return <>
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={mutation.isPending} className="space-y-4">
        <div className="flex flex-wrap gap-4 text-sm"><label className="flex items-center gap-2"><input type="radio" name="modo-ajuste" checked={modo === "ajuste"} onChange={() => { setModo("ajuste"); setQuantidade(""); }} /> Ajustar variação</label><label className="flex items-center gap-2"><input type="radio" name="modo-ajuste" checked={modo === "contagem"} onChange={() => { setModo("contagem"); setQuantidade(""); }} /> Contagem física</label></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5"><Label htmlFor="produto-ajuste">Produto</Label><select id="produto-ajuste" required className="h-10 w-full rounded-md border border-border bg-surface px-2 text-sm" value={produtoId || ""} onChange={(e) => { setProdutoId(Number(e.target.value)); setTipoSaldo("unidades_fechadas"); setQuantidade(""); }}><option value="">Selecione o produto</option>{produtos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></div>
          <div className="space-y-1.5"><Label htmlFor="tipo-saldo-ajuste">Saldo a corrigir</Label><select id="tipo-saldo-ajuste" className="h-10 w-full rounded-md border border-border bg-surface px-2 text-sm" value={tipoSaldo} onChange={(e) => { setTipoSaldo(e.target.value as TipoSaldoEstoque); setQuantidade(""); }}><option value="unidades_fechadas">Unidades fechadas</option>{produto?.tipoEstoque === "liquido" && <option value="volume_aberto_ml">Volume aberto (ml)</option>}</select></div>
          <div className="space-y-1.5"><Label htmlFor="quantidade-ajuste">{modo === "contagem" ? "Quantidade contada" : "Variação (+ / −)"}</Label><Input id="quantidade-ajuste" type="number" required step="1" min={modo === "contagem" ? 0 : undefined} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="motivo-ajuste">Motivo</Label><Input id="motivo-ajuste" required placeholder="Ex.: inventário, perda, avaria" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></div>
        </div>
        <p className="text-sm text-text-secondary">Saldo atual: <span className="font-mono">{saldo ?? "—"}</span> {tipoSaldo === "volume_aberto_ml" ? "ml" : "unidades"}.</p>
        <p className="text-xs text-text-muted">{modo === "contagem" ? "Informe o que contou. A diferença será registrada como movimento, preservando o histórico." : "Use valor positivo para acrescentar e negativo para retirar."}</p>
        <Button type="submit" disabled={mutation.isPending || !valido}>Revisar {modo === "contagem" ? "contagem" : "ajuste"}</Button>
      </fieldset>
    </form>
    <AlertDialog open={confirmando} onOpenChange={(aberto) => { if (!mutation.isPending) setConfirmando(aberto); }}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Confirmar {modo === "contagem" ? "contagem" : "ajuste"}?</AlertDialogTitle><AlertDialogDescription>{produto?.nome}: {modo === "contagem" ? `saldo contado de ${quantidadeNumero}` : `variação de ${quantidadeNumero > 0 ? "+" : ""}${quantidadeNumero}`} {tipoSaldo === "volume_aberto_ml" ? "ml abertos" : "unidades fechadas"}. Motivo: {motivo}. {modo === "contagem" && "A diferença usa o saldo no momento da confirmação."}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={mutation.isPending}>Voltar</AlertDialogCancel><AlertDialogAction disabled={mutation.isPending} onClick={(e) => { e.preventDefault(); void registrar(); }}>{mutation.isPending ? "Registrando..." : "Confirmar"}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}
