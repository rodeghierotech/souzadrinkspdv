"use client";

import { useMemo, useState } from "react";
import { useVendas, type VendaAPI } from "@/hooks/use-vendas";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { CalendarDays, CheckCircle, ChevronDown, ChevronUp, Clock, History, RefreshCw, RotateCcw, Search, ShoppingBag, TrendingUp } from "lucide-react";

const statusOpcoes = [
  { value: "todos", label: "Todos" },
  { value: "confirmado", label: "Confirmados" },
  { value: "pendente", label: "Pendentes" },
  { value: "estornado", label: "Estornados" },
] as const;

const pagamentoOpcoes = [
  { value: "todos", label: "Todos os pagamentos" },
  { value: "dinheiro", label: "Dinheiro" },
  { value: "pix", label: "PIX" },
  { value: "cartao", label: "Cartão" },
  { value: "misto", label: "Misto" },
  { value: "nao_informado", label: "Não informado" },
] as const;

function titulo(registro: VendaAPI) {
  if (registro.tipo === "recebimento_comanda") return "Recebimento · " + (registro.clienteLabel || registro.comandaLabel || "Comanda");
  if (registro.tipo === "debito_comanda") return "Consumo lançado em comanda";
  return registro.origem === "legado" ? "Venda legada" : "Venda no balcão";
}

function badge(registro: VendaAPI) {
  if (registro.statusHistorico === "estornado") return { texto: "Estornado", classe: "text-danger border-danger/30 bg-danger/5" };
  if (registro.statusHistorico === "pendente") return { texto: "Pendente", classe: "text-warning border-warning/30 bg-warning/5" };
  return { texto: "Confirmado", classe: "text-success border-success/30 bg-success/5" };
}

function RegistroCard({ registro }: { registro: VendaAPI }) {
  const [aberto, setAberto] = useState(false);
  const estado = badge(registro);
  return (
    <article className="rounded-xl border border-border bg-surface-elevated overflow-hidden">
      <button type="button" aria-expanded={aberto} onClick={() => setAberto((valor) => !valor)} className="w-full p-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/50">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <strong className="text-sm text-text-primary">{titulo(registro)}</strong>
              <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full border font-medium", estado.classe)}>{estado.texto}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full border border-border text-text-muted">{registro.origem === "legado" ? "Legado" : "Novo PDV"}</span>
            </div>
            <div className="mt-1 flex items-center gap-3 text-xs text-text-muted flex-wrap">
              <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{registro.createdAt ? formatDate(registro.createdAt) : "Data não informada"}</span>
              <span>{registro.formaPagamentoLabel || "Não informado"}</span>
              {registro.itens.length > 0 && <span className="flex items-center gap-1"><ShoppingBag className="w-3 h-3" />{registro.itens.reduce((total, item) => total + item.quantidade, 0)} itens</span>}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={cn("font-mono font-bold", registro.statusHistorico === "estornado" ? "text-text-muted line-through" : "text-gold")}>{formatCurrency(registro.totalFinal ?? registro.total)}</span>
            {aberto ? <ChevronUp className="w-4 h-4 text-text-muted" /> : <ChevronDown className="w-4 h-4 text-text-muted" />}
          </div>
        </div>
      </button>
      {aberto && (
        <div className="border-t border-border px-3.5 py-3 space-y-3 text-xs">
          {registro.itens.length > 0 && (
            <div className="space-y-1.5">
              <p className="uppercase tracking-wide text-[10px] text-text-muted font-semibold">Itens</p>
              {registro.itens.map((item) => (
                <div key={(registro.historicoId || String(registro.id)) + ":" + item.id} className="flex justify-between gap-3 text-text-secondary">
                  <span className="truncate">{item.quantidade}× {item.nomeProduto}</span>
                  <span className="font-mono shrink-0">{formatCurrency(item.subtotal)}</span>
                </div>
              ))}
            </div>
          )}
          {registro.parcelas && registro.parcelas.length > 0 && (
            <div className="space-y-1.5">
              <p className="uppercase tracking-wide text-[10px] text-text-muted font-semibold">Pagamento</p>
              {registro.parcelas.map((parcela, indice) => <div key={parcela.formaPagamento + ":" + indice} className="flex justify-between text-text-secondary"><span className="capitalize">{parcela.formaPagamento}</span><span className="font-mono">{formatCurrency(parcela.valorCentavos / 100)}</span></div>)}
            </div>
          )}
          {registro.destinos && registro.destinos.length > 0 && (
            <div className="space-y-1.5">
              <p className="uppercase tracking-wide text-[10px] text-text-muted font-semibold">Destinos</p>
              {registro.destinos.map((destino, indice) => <div key={destino.label + ":" + indice} className="flex justify-between gap-3 text-text-secondary"><span>{destino.label}{destino.saldoRestanteCentavos != null ? " · saldo " + formatCurrency(destino.saldoRestanteCentavos / 100) : ""}</span><span className="font-mono">{formatCurrency(destino.valorCentavos / 100)}</span></div>)}
            </div>
          )}
          {registro.tipo === "recebimento_comanda" && registro.saldoRestanteCentavos != null && <div className="flex justify-between border-t border-border pt-2 text-text-primary"><span>Saldo após recebimento</span><strong className="font-mono">{formatCurrency(registro.saldoRestanteCentavos / 100)}</strong></div>}
        </div>
      )}
    </article>
  );
}

export default function HistoricoPage() {
  const [status, setStatus] = useState("todos");
  const [formaPagamento, setFormaPagamento] = useState("todos");
  const [busca, setBusca] = useState("");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const filtros = { limit: 200, status, formaPagamento, busca: busca || undefined, dataInicio: dataInicio || undefined, dataFim: dataFim || undefined };
  const { data: registros = [], isLoading, isError, refetch, isFetching } = useVendas(filtros);

  const resumo = useMemo(() => {
    const confirmados = registros.filter((item) => item.statusHistorico === "confirmado");
    const total = confirmados.filter((item) => item.tipo !== "debito_comanda").reduce((soma, item) => soma + (item.totalFinal ?? item.total), 0);
    return { total, confirmados: confirmados.length, pendentes: registros.filter((item) => item.statusHistorico === "pendente").length, estornados: registros.filter((item) => item.statusHistorico === "estornado").length };
  }, [registros]);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <header className="p-4 border-b border-border bg-surface space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2"><History className="w-4 h-4 text-gold" /><h1 className="font-semibold text-sm text-text-primary">Histórico unificado</h1><span className="text-xs text-text-muted">{registros.length} registros</span></div>
          <Button variant="ghost" size="icon-sm" onClick={() => refetch()} disabled={isFetching} title="Atualizar"><RefreshCw className={cn("w-3.5 h-3.5", isFetching && "animate-spin")} /></Button>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="rounded-xl border border-gold/20 bg-gold/5 p-3"><div className="flex items-center gap-1.5 text-[10px] uppercase text-gold"><TrendingUp className="w-3 h-3" />Recebido</div><strong className="text-lg text-gold font-mono">{formatCurrency(resumo.total)}</strong></div>
          <div className="rounded-xl border border-border bg-surface-elevated p-3"><div className="flex items-center gap-1.5 text-[10px] uppercase text-text-muted"><CheckCircle className="w-3 h-3 text-success" />Confirmados</div><strong className="text-lg text-text-primary">{resumo.confirmados}</strong></div>
          <div className="rounded-xl border border-border bg-surface-elevated p-3"><div className="flex items-center gap-1.5 text-[10px] uppercase text-text-muted"><Clock className="w-3 h-3 text-warning" />Pendentes</div><strong className="text-lg text-text-primary">{resumo.pendentes}</strong></div>
          <div className="rounded-xl border border-border bg-surface-elevated p-3"><div className="flex items-center gap-1.5 text-[10px] uppercase text-text-muted"><RotateCcw className="w-3 h-3 text-danger" />Estornados</div><strong className="text-lg text-text-primary">{resumo.estornados}</strong></div>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {statusOpcoes.map((opcao) => <button key={opcao.value} onClick={() => setStatus(opcao.value)} className={cn("px-3 py-1.5 rounded-lg border text-xs whitespace-nowrap", status === opcao.value ? "border-gold/40 bg-gold/10 text-gold" : "border-border text-text-muted")}>{opcao.label}</button>)}
        </div>
        <label className="relative block">
          <span className="sr-only">Buscar no histórico</span>
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted" />
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente, comanda ou produto" className="w-full h-8 rounded-lg border border-border bg-surface-elevated pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted" />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1.2fr] gap-2">
          <label className="text-xs text-text-muted flex items-center gap-2"><CalendarDays className="w-3.5 h-3.5" /><input type="date" value={dataInicio} max={dataFim || undefined} onChange={(e) => setDataInicio(e.target.value)} className="min-w-0 flex-1 h-8 rounded-lg border border-border bg-surface-elevated px-2 text-text-primary [color-scheme:dark]" /></label>
          <label className="text-xs text-text-muted flex items-center gap-2"><span>até</span><input type="date" value={dataFim} min={dataInicio || undefined} onChange={(e) => setDataFim(e.target.value)} className="min-w-0 flex-1 h-8 rounded-lg border border-border bg-surface-elevated px-2 text-text-primary [color-scheme:dark]" /></label>
          <label className="sr-only" htmlFor="filtro-pagamento">Forma de pagamento</label>
          <select id="filtro-pagamento" value={formaPagamento} onChange={(e) => setFormaPagamento(e.target.value)} className="h-8 rounded-lg border border-border bg-surface-elevated px-2 text-xs text-text-primary">{pagamentoOpcoes.map((opcao) => <option key={opcao.value} value={opcao.value}>{opcao.label}</option>)}</select>
        </div>
      </header>
      <ScrollArea className="flex-1">
        <div className="p-3 md:p-4 max-w-4xl mx-auto space-y-2">
          {isLoading ? Array.from({ length: 6 }).map((_, indice) => <div key={indice} className="h-20 rounded-xl border border-border bg-surface-elevated shimmer-bg" />) : isError ? <div className="py-16 text-center"><p className="text-danger text-sm">Não foi possível carregar o histórico.</p><Button className="mt-3" variant="outline" onClick={() => refetch()}>Tentar novamente</Button></div> : registros.length === 0 ? <div className="py-16 text-center text-text-muted text-sm">Nenhum registro encontrado para os filtros.</div> : registros.map((registro) => <RegistroCard key={registro.historicoId || (String(registro.origem) + ":" + registro.id)} registro={registro} />)}
        </div>
      </ScrollArea>
    </div>
  );
}
