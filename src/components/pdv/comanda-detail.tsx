"use client";

import { useRef, useState } from "react";
import { ArrowLeft, CheckCircle, CircleCheck, CircleDot, CircleX, Clock, LayoutList, MessageCircle, ShoppingCart, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { QuantityControl } from "@/components/ui/quantity-control";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAddItem, useEstornarRecebimento, useReceberComanda, useRemoveItem, useUpdateComanda } from "@/hooks/use-comandas";
import { formatarCentavos, lerCentavos } from "@/hooks/use-caixa";
import { ErroItemComandaApi } from "@/lib/command-item-request";
import { rotuloApresentacaoComanda } from "@/lib/comanda-review-utils";
import type { ConfirmacaoEstoque } from "@/lib/domain/inventory";
import { validarParcelas, type ParcelaCheckout } from "@/lib/pdv-checkout";
import { paymentLabel, type ReceiptDocument } from "@/lib/receipts";
import { prepararTentativaVenda, type TentativaVenda } from "@/lib/sales-request";
import { cn, formatCurrency, formatDateRelative, formatTime } from "@/lib/utils";
import type { ComandaAPI, ComandaItemAPI } from "@/types";
import { PaymentParts } from "./payment-parts";
import { StockConfirmationModal } from "./stock-confirmation-modal";
import { ReceiptPreviewDialog } from "@/components/shared/receipt-preview-dialog";

interface ComandaDetailProps {
  comanda: ComandaAPI;
  onClose?: () => void;
  onBackToManagement?: () => void;
  onCancelada?: () => void;
  onFechada?: () => void;
  mutationsEnabled?: boolean;
  receiptReversalEnabled?: boolean;
}

export function ComandaDetail({ comanda, onClose, onBackToManagement, onCancelada, onFechada, mutationsEnabled = false, receiptReversalEnabled = false }: ComandaDetailProps) {
  const removeItemMutation = useRemoveItem();
  const addItemMutation = useAddItem();
  const updateComanda = useUpdateComanda();
  const receberMutation = useReceberComanda();
  const estornarMutation = useEstornarRecebimento();
  const [showReceber, setShowReceber] = useState(false);
  const [valorReceber, setValorReceber] = useState("");
  const [desconto, setDesconto] = useState("");
  const [parcelas, setParcelas] = useState<ParcelaCheckout[]>([]);
  const [entregue, setEntregue] = useState("");
  const tentativaReceber = useRef<TentativaVenda<{ valorCentavos: number; descontoCentavos: number; parcelas: ParcelaCheckout[]; valorRecebidoDinheiroCentavos?: number }> | null>(null);
  const [incrementoPendente, setIncrementoPendente] = useState<ComandaItemAPI | null>(null);
  const [confirmacoesIncremento, setConfirmacoesIncremento] = useState<ConfirmacaoEstoque[]>([]);
  const [receipt, setReceipt] = useState<ReceiptDocument | null>(null);
  const [retornoAposComprovante, setRetornoAposComprovante] = useState(false);
  const [loadingItems, setLoadingItems] = useState<Record<number, boolean>>({});

  const isAberta = comanda.status === "aberta";
  const saldoCentavos = comanda.saldoCentavos ?? Math.round(comanda.total * 100);
  const totalQtd = comanda.itens.reduce((total, item) => total + item.quantidade, 0);

  const setItemLoading = (itemId: number, value: boolean) => setLoadingItems((atual) => ({ ...atual, [itemId]: value }));

  const handleIncrease = async (item: ComandaItemAPI) => {
    if (!mutationsEnabled || item.acao?.tipo !== "item_legado") return;
    setItemLoading(item.id, true);
    try {
      await addItemMutation.mutateAsync({ comandaId: comanda.id, produtoId: item.produtoId, apresentacaoId: item.apresentacaoId ?? undefined, quantidade: 1 });
    } catch (error) {
      if (error instanceof ErroItemComandaApi && error.status === 409 && error.confirmacoes?.length) {
        setIncrementoPendente(item);
        setConfirmacoesIncremento(error.confirmacoes);
        return;
      }
      toast.error(error instanceof Error ? error.message : "Erro ao aumentar quantidade");
    } finally {
      setItemLoading(item.id, false);
    }
  };

  const handleDecrease = async (item: ComandaItemAPI) => {
    if (!mutationsEnabled || item.acao?.tipo !== "item_legado") return;
    setItemLoading(item.id, true);
    try {
      await removeItemMutation.mutateAsync({ comandaId: comanda.id, itemId: item.acao.itemId, removeAll: false });
    } catch {
      toast.error("Erro ao diminuir quantidade");
    } finally {
      setItemLoading(item.id, false);
    }
  };

  const confirmarIncremento = async (confirmacoes: ConfirmacaoEstoque[]) => {
    if (!incrementoPendente || !mutationsEnabled) return;
    try {
      await addItemMutation.mutateAsync({ comandaId: comanda.id, produtoId: incrementoPendente.produtoId, apresentacaoId: incrementoPendente.apresentacaoId ?? undefined, quantidade: 1, confirmacoes });
      setIncrementoPendente(null);
      setConfirmacoesIncremento([]);
      toast.success("Item adicionado");
    } catch (error) {
      if (error instanceof ErroItemComandaApi && error.status === 409 && error.confirmacoes?.length) {
        setConfirmacoesIncremento(error.confirmacoes);
        return;
      }
      toast.error(error instanceof Error ? error.message : "Erro ao confirmar estoque");
    }
  };

  const handleRemoveAll = async (item: ComandaItemAPI, nome: string) => {
    if (!mutationsEnabled || !item.acao) return;
    setItemLoading(item.id, true);
    try {
      await removeItemMutation.mutateAsync({
        comandaId: comanda.id,
        itemId: item.acao.tipo === "item_legado" ? item.acao.itemId : undefined,
        lancamentoId: item.acao.tipo === "consumo_inteiro" ? item.acao.lancamentoId : undefined,
        removeAll: true,
      });
      toast.success(item.acao.tipo === "consumo_inteiro" ? "Consumo completo removido" : `"${nome}" removido`);
    } catch {
      toast.error("Erro ao remover");
    } finally {
      setItemLoading(item.id, false);
    }
  };

  const handleCancelar = async () => {
    if (!mutationsEnabled) return;
    try {
      await updateComanda.mutateAsync({ id: comanda.id, data: { status: "cancelada" } });
      toast.success("Comanda cancelada");
      if (onCancelada) onCancelada();
      else onClose?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao cancelar");
    }
  };

  const abrirRecebimento = () => {
    if (!mutationsEnabled) return;
    const texto = (saldoCentavos / 100).toFixed(2).replace(".", ",");
    setValorReceber(texto);
    setDesconto("");
    setParcelas([{ formaPagamento: "dinheiro", valorCentavos: saldoCentavos }]);
    setEntregue(texto);
    setShowReceber(true);
  };

  const handleReceber = async () => {
    if (!mutationsEnabled) return;
    try {
      const valorCentavos = lerCentavos(valorReceber);
      const descontoCentavos = desconto.trim() ? lerCentavos(desconto) : 0;
      if (valorCentavos + descontoCentavos > saldoCentavos) throw new Error("Recebimento e desconto não podem superar o saldo.");
      if (valorCentavos + descontoCentavos === 0) throw new Error("Informe um recebimento ou desconto.");
      const dinheiro = parcelas.some((parcela) => parcela.formaPagamento === "dinheiro") ? lerCentavos(entregue) : undefined;
      if (valorCentavos > 0) validarParcelas(valorCentavos, parcelas, dinheiro);
      else if (parcelas.length) throw new Error("Remova as parcelas quando o valor recebido for zero.");
      const tentativa = prepararTentativaVenda({ valorCentavos, descontoCentavos, parcelas, ...(dinheiro !== undefined ? { valorRecebidoDinheiroCentavos: dinheiro } : {}) }, tentativaReceber.current);
      tentativaReceber.current = tentativa;
      const resultado = await receberMutation.mutateAsync({ comandaId: comanda.id, ...tentativa.variaveis });
      tentativaReceber.current = null;
      setShowReceber(false);
      setReceipt({
        kind: "recebimento_comanda",
        title: resultado.saldoCentavos === 0 ? "Fechamento de comanda" : "Recebimento de comanda",
        identifier: resultado.comanda.identificador,
        issuedAt: resultado.recebimento.createdAt,
        totalCentavos: resultado.recebimento.totalCentavos + resultado.descontoCentavos,
        items: [],
        payments: resultado.parcelas.map((parcela: { formaPagamento: "dinheiro" | "pix" | "cartao"; tipoCartao?: "debito" | "credito" | null; valorCentavos: number }) => ({ label: paymentLabel(parcela.formaPagamento, parcela.tipoCartao), valueCentavos: parcela.valorCentavos })),
        details: [{ label: "Saldo restante", value: formatarCentavos(resultado.saldoCentavos) }, ...(resultado.descontoCentavos ? [{ label: "Desconto", value: formatarCentavos(resultado.descontoCentavos) }] : []), ...(resultado.recebimento.trocoCentavos ? [{ label: "Troco", value: formatarCentavos(resultado.recebimento.trocoCentavos) }] : [])],
      });
      toast.success(resultado.saldoCentavos === 0 ? "Comanda quitada" : "Recebimento parcial registrado");
      setRetornoAposComprovante(resultado.saldoCentavos === 0);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao receber");
    }
  };

  return (
    <section className="flex min-h-full flex-col bg-surface lg:h-full lg:min-h-0 lg:grid lg:grid-cols-[minmax(0,1fr)_clamp(360px,30vw,420px)] lg:overflow-hidden" aria-label="Revisão da comanda">
      <div className="flex min-h-[18rem] flex-1 flex-col border-b border-border lg:min-h-0 lg:border-b-0 lg:border-r">
        <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <LayoutList className="size-4 text-gold" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-text-primary">Itens da comanda</h2>
            <span className="rounded-full bg-gold/15 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-gold">{totalQtd}</span>
          </div>
          <span className="text-xs text-text-muted">{totalQtd === 1 ? "1 item" : `${totalQtd} itens`}</span>
        </div>

        <ScrollArea className="min-h-0 flex-1">
          <div className="divide-y divide-border/70 px-3 sm:px-4">
            {comanda.itens.length === 0 ? <div className="flex min-h-56 flex-col items-center justify-center px-6 text-center"><ShoppingCart className="mb-3 size-9 text-text-muted/30" aria-hidden="true" /><p className="text-sm text-text-secondary">Comanda vazia</p><p className="mt-1 text-xs text-text-muted">Volte aos produtos para adicionar itens.</p>{onClose && <Button variant="outline" size="sm" className="mt-4" onClick={onClose}>Adicionar produtos</Button>}</div> : comanda.itens.map((item) => {
              const isLoading = Boolean(loadingItems[item.id]);
              return <article key={item.id} className="py-3 first:pt-4 last:pb-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><h3 className="truncate text-sm font-medium text-text-primary">{item.produto.nome}</h3><p className="mt-0.5 text-xs text-text-muted">{rotuloApresentacaoComanda(item)} · {formatCurrency(item.precoUnitario)} cada{item.geloNovo !== undefined && item.geloNovo !== null ? ` · ${item.geloNovo ? "Gelo novo" : "Sem gelo"}` : ""}</p></div>
                  <p className="shrink-0 font-mono text-sm font-bold text-gold">{formatCurrency(item.subtotal)}</p>
                </div>
                <div className="mt-3 flex min-h-8 items-center justify-between gap-3">
                  {isAberta && mutationsEnabled && item.acao?.tipo === "item_legado" ? <QuantityControl quantity={item.quantidade} onIncrease={() => handleIncrease(item)} onDecrease={() => handleDecrease(item)} loading={isLoading} size="sm" /> : <span className="text-xs text-text-muted">Qtd. {item.quantidade}</span>}
                  {isAberta && mutationsEnabled && item.acao?.tipo === "item_legado" && <Button type="button" variant="ghost" size="icon-sm" disabled={isLoading} onClick={() => handleRemoveAll(item, item.produto.nome)} aria-label={`Remover ${item.produto.nome}`} className="text-text-muted hover:text-danger"><Trash2 className="size-3.5" /></Button>}
                  {isAberta && mutationsEnabled && item.acao?.tipo === "consumo_inteiro" && <Button type="button" variant="outline" size="sm" disabled={isLoading} onClick={() => handleRemoveAll(item, item.produto.nome)} className="border-danger/20 text-danger hover:bg-danger/5 hover:text-danger"><Trash2 className="size-3.5" />Remover consumo</Button>}
                  {isAberta && item.origem === "consumo" && !item.acao && <span className="rounded-md border border-border px-2 py-1 text-[10px] text-text-muted">Mesmo consumo</span>}
                </div>
              </article>;
            })}
          </div>
        </ScrollArea>
      </div>

      <aside className="flex min-h-0 flex-col bg-surface-elevated lg:overflow-hidden">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
          {onClose ? <Button variant="ghost" size="sm" onClick={onClose}><ArrowLeft className="size-3.5" aria-hidden="true" />Produtos</Button> : <span />}
          {onBackToManagement && <Button variant="ghost" size="sm" onClick={onBackToManagement}>Comandas</Button>}
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
          <div className="border-b border-border/70 pb-3">
            <div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-lg font-bold gold-text">{comanda.identificador}</h2><span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium", comanda.status === "aberta" ? "border-success/30 bg-success/10 text-success" : comanda.status === "fechada" ? "border-border bg-surface text-text-muted" : "border-danger/30 bg-danger/10 text-danger")}>{comanda.status === "aberta" ? <><CircleDot className="size-3" aria-hidden="true" />Aberta</> : comanda.status === "fechada" ? <><CircleCheck className="size-3" aria-hidden="true" />Fechada</> : <><CircleX className="size-3" aria-hidden="true" />Cancelada</>}</span></div>
            <p className="mt-1 text-sm text-text-secondary">{comanda.cliente?.nome || "Cliente não identificado"}</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-text-muted"><Clock className="size-3" aria-hidden="true" />{formatDateRelative(comanda.createdAt)} · {formatTime(comanda.createdAt)} · {totalQtd} {totalQtd === 1 ? "item" : "itens"}</p>
            {comanda.cliente?.telefone && <p className="mt-1 text-xs text-text-muted">{comanda.cliente.telefone}</p>}
            {comanda.observacao && <p className="mt-2 flex items-center gap-1.5 rounded-md bg-surface px-2 py-1.5 text-xs italic text-text-secondary"><MessageCircle className="size-3 shrink-0" aria-hidden="true" />{comanda.observacao}</p>}
          </div>

          <div className="space-y-1.5 border-b border-border/70 pb-3">
            <div className="flex justify-between text-sm"><span className="text-text-muted">Total consumido</span><span className="font-mono text-text-secondary">{formatCurrency(comanda.total)}</span></div>
            <div className="flex items-end justify-between gap-3 pt-1"><span className="text-sm font-medium text-text-secondary">Saldo atual</span><span className={cn("font-mono text-3xl font-bold leading-none", saldoCentavos > 0 ? "text-gold" : "text-success")}>{formatarCentavos(saldoCentavos)}</span></div>
          </div>

          {comanda.lancamentos && comanda.lancamentos.length > 0 && <div><p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-text-muted">Extrato</p><div className="space-y-1">{comanda.lancamentos.map((lancamento) => <div key={lancamento.id} className="flex items-center justify-between gap-2 rounded-md bg-surface px-2 py-1.5 text-xs"><span className="min-w-0 truncate text-text-secondary">{lancamento.descricao}</span><span className={cn("shrink-0 font-mono", lancamento.tipo === "debito" ? "text-danger" : "text-success")}>{lancamento.tipo === "debito" ? "+" : "-"}{formatarCentavos(lancamento.valorCentavos)}</span>{(mutationsEnabled || receiptReversalEnabled) && lancamento.tipo === "credito" && lancamento.origemTipo === "recebimento" && lancamento.origemId && <button disabled={estornarMutation.isPending} className="shrink-0 text-danger underline disabled:opacity-50" onClick={async () => { try { await estornarMutation.mutateAsync({ comandaId: comanda.id, recebimentoId: lancamento.origemId! }); toast.success("Recebimento estornado"); } catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao estornar"); } }}>Estornar</button>}</div>)}</div></div>}

          {isAberta && !mutationsEnabled && <div className="rounded-lg border border-border bg-surface px-3 py-2 text-center text-xs text-text-muted">Modo consulta · alterações desabilitadas</div>}
          {!isAberta && <div className="rounded-lg border border-border bg-surface px-3 py-2 text-center text-xs text-text-muted">{comanda.status === "fechada" ? `Fechada em ${formatTime(comanda.fechadaAt)}` : "Comanda cancelada"}</div>}
        </div>

        {isAberta && mutationsEnabled && <div className="shrink-0 space-y-2 border-t border-border p-3"><Button className="h-12 w-full text-base font-bold" onClick={abrirRecebimento} disabled={receberMutation.isPending || saldoCentavos <= 0}>{receberMutation.isPending ? <span className="size-4 animate-spin rounded-full border-2 border-background/30 border-t-background" /> : <CheckCircle className="size-5" aria-hidden="true" />}Receber</Button><AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" size="sm" className="w-full text-danger hover:bg-danger/5 hover:text-danger"><XCircle className="size-3.5" />Cancelar comanda</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Cancelar esta comanda?</AlertDialogTitle><AlertDialogDescription>A comanda <strong className="text-text-primary">"{comanda.identificador}"</strong> com total de <strong className="text-gold">{formatCurrency(comanda.total)}</strong> será cancelada. Esta ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Voltar</AlertDialogCancel><AlertDialogAction className="border border-danger/20 bg-danger/10 text-danger hover:bg-danger/20" onClick={handleCancelar}>Sim, cancelar</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div>}
      </aside>

      <Dialog open={showReceber} onOpenChange={setShowReceber}><DialogContent><DialogHeader><DialogTitle>Receber comanda</DialogTitle><DialogDescription>Saldo atual: {formatarCentavos(saldoCentavos)}. Informe um desconto para abater a diferença sem registrá-la como pagamento.</DialogDescription></DialogHeader><div className="space-y-3"><div><label className="text-xs text-text-muted">Desconto (R$)</label><Input value={desconto} inputMode="decimal" placeholder="0,00" onChange={(event) => { setDesconto(event.target.value); try { const valorDesconto = lerCentavos(event.target.value); const valorRecebido = saldoCentavos - valorDesconto; if (valorRecebido < 0) return; const texto = (valorRecebido / 100).toFixed(2).replace(".", ","); setValorReceber(texto); setParcelas(valorRecebido ? [{ formaPagamento: "dinheiro", valorCentavos: valorRecebido }] : []); setEntregue(texto); } catch {} }} /></div><div><label className="text-xs text-text-muted">Valor a receber</label><Input value={valorReceber} onChange={(event) => { setValorReceber(event.target.value); try { const valor = lerCentavos(event.target.value); setParcelas(valor ? [{ formaPagamento: "dinheiro", valorCentavos: valor }] : []); setEntregue(event.target.value); } catch {} }} /></div><PaymentParts totalCentavos={(() => { try { return lerCentavos(valorReceber); } catch { return 0; } })()} parcelas={parcelas} onChange={setParcelas} entregue={entregue} onEntregueChange={setEntregue} /></div><DialogFooter><Button variant="outline" onClick={() => setShowReceber(false)}>Cancelar</Button><Button onClick={handleReceber} disabled={receberMutation.isPending || !mutationsEnabled}>Confirmar recebimento</Button></DialogFooter></DialogContent></Dialog>
      <StockConfirmationModal open={confirmacoesIncremento.length > 0} confirmacoes={confirmacoesIncremento} nomes={incrementoPendente ? { [incrementoPendente.produtoId]: incrementoPendente.produto.nome } : {}} onDismiss={() => { setIncrementoPendente(null); setConfirmacoesIncremento([]); }} onConfirm={confirmarIncremento} pending={addItemMutation.isPending} disabled={!mutationsEnabled} />
      <ReceiptPreviewDialog
        open={Boolean(receipt)}
        onOpenChange={(open) => {
          if (open) return;
          setReceipt(null);
          if (retornoAposComprovante) {
            setRetornoAposComprovante(false);
            onFechada?.();
          }
        }}
        receipt={receipt}
      />
    </section>
  );
}
