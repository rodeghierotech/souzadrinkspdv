"use client";

import { useEffect, useReducer, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, LayoutGrid, Plus, RefreshCw, Zap } from "lucide-react";
import { useCaixaAtual } from "@/hooks/use-caixa";
import { useComanda, useComandasAbertas } from "@/hooks/use-comandas";
import { ComandaList } from "@/components/pdv/comanda-list";
import { ComandaDetail } from "@/components/pdv/comanda-detail";
import { ComandaOperationBar } from "@/components/pdv/comanda-operation-bar";
import { NovaComandaModal } from "@/components/pdv/nova-comanda-modal";
import { ProductSelector } from "@/components/pdv/product-selector";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  estadoInicialOperacaoComanda,
  podeOperarComanda,
  reduzirOperacaoComanda,
} from "@/lib/comanda-operation-state";
import { cn, formatCurrency } from "@/lib/utils";
import type { ComandaAPI } from "@/types";

export default function PDVPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: comandas = [], isLoading: listaCarregando, refetch: atualizarComandas, isFetching } = useComandasAbertas();
  const { data: caixaAtual, isLoading: caixaCarregando } = useCaixaAtual();
  const [operacao, dispatch] = useReducer(reduzirOperacaoComanda, estadoInicialOperacaoComanda);
  const [showNovaComanda, setShowNovaComanda] = useState(false);
  const detalheComanda = useComanda(operacao.comandaId);

  const caixaAberto = caixaAtual?.sessao.status === "aberto";
  const comandaSelecionada = detalheComanda.data;
  const comandaAberta = comandaSelecionada ? podeOperarComanda(comandaSelecionada.status) : false;
  const mutacoesPermitidas = Boolean(caixaAberto && comandaAberta);
  const totalAberto = comandas.reduce((total, comanda) => total + comanda.total, 0);

  useEffect(() => {
    if (searchParams.get("novaComanda") !== "1") return;
    setShowNovaComanda(true);
    const proximosParametros = new URLSearchParams(searchParams.toString());
    proximosParametros.delete("novaComanda");
    const destino = proximosParametros.size ? `/pdv?${proximosParametros}` : "/pdv";
    router.replace(destino, { scroll: false });
  }, [router, searchParams]);

  const abrirProdutos = (comanda: ComandaAPI) => {
    dispatch({ tipo: "abrir_produtos", comandaId: comanda.id });
  };

  const abrirComandaNova = (comanda: ComandaAPI) => {
    setShowNovaComanda(false);
    dispatch({ tipo: "abrir_produtos", comandaId: comanda.id });
  };

  const voltarGerenciamento = () => {
    dispatch({ tipo: "voltar_gerenciamento" });
  };

  const atualizar = async () => {
    await Promise.all([
      atualizarComandas(),
      operacao.comandaId ? detalheComanda.refetch() : Promise.resolve(),
    ]);
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <LayoutGrid className="size-4 shrink-0 text-gold" aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-text-primary">
              {operacao.etapa === "gerenciamento" ? "PDV" : operacao.etapa === "produtos" ? "Adicionar produtos" : "Revisar comanda"}
            </h1>
            {operacao.etapa === "gerenciamento" && <p className="mt-0.5 text-xs text-text-muted">Gerencie as comandas em atendimento</p>}
          </div>
          {operacao.etapa === "gerenciamento" && <div className="ml-1 hidden items-center gap-1.5 sm:flex">
            <div className={cn("size-1.5 rounded-full", caixaAberto ? "animate-pulse bg-success" : "bg-danger")} />
            <span className="text-xs text-text-muted">{caixaCarregando ? "Caixa..." : caixaAberto ? "Caixa aberto" : "Caixa fechado"} · {comandas.length} aberta{comandas.length !== 1 ? "s" : ""}</span>
            {totalAberto > 0 && <span className="text-xs text-gold">· {formatCurrency(totalAberto)}</span>}
          </div>}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {operacao.etapa === "gerenciamento" && <Button size="sm" onClick={() => setShowNovaComanda(true)}><Plus className="size-3.5" />Nova comanda</Button>}
          <Link href="/pdv/rapido" className="hidden items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-text-muted transition-all hover:border-gold/30 hover:text-gold sm:flex">
            <Zap className="size-3.5" aria-hidden="true" />
            Rápido
          </Link>
          <Button variant="ghost" size="icon-sm" onClick={atualizar} disabled={isFetching || detalheComanda.isFetching} title="Atualizar">
            <RefreshCw className={cn("size-3.5", (isFetching || detalheComanda.isFetching) && "animate-spin")} />
          </Button>
        </div>
      </header>

      {!caixaCarregando && !caixaAberto && <div className="shrink-0 border-b border-danger/20 bg-danger/8 px-4 py-2 text-xs text-danger">Caixa fechado: consultas continuam disponíveis, mas consumos e recebimentos estão bloqueados. <Link href="/caixa" className="font-semibold underline">Abrir caixa</Link></div>}

      {operacao.etapa === "gerenciamento" && (
        <main className="min-h-0 flex-1 overflow-hidden bg-surface/50">
          <ComandaList
            comandas={comandas}
            onSelect={abrirProdutos}
            isLoading={listaCarregando}
            onNew={() => setShowNovaComanda(true)}
          />
        </main>
      )}

      {operacao.etapa !== "gerenciamento" && operacao.comandaId !== null && (
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden bg-surface">
          {detalheComanda.isLoading && <EstadoOperacao titulo="Carregando comanda" descricao="Buscando os dados atualizados do atendimento." />}
          {detalheComanda.isError && <EstadoOperacao titulo="Não foi possível abrir esta comanda" descricao="Ela pode ter sido encerrada em outro atendimento. Atualize ou volte para a lista." acao="Voltar às comandas" onAcao={voltarGerenciamento} />}
          {comandaSelecionada && operacao.etapa === "produtos" && (
            <>
              <CabecalhoOperacao comanda={comandaSelecionada} onBack={voltarGerenciamento} />
              {!comandaAberta && <AvisoComandaEncerrada onBack={voltarGerenciamento} />}
              <div className="min-h-0 flex-1 overflow-hidden">
                <ProductSelector comandaId={comandaSelecionada.id} mutationsEnabled={mutacoesPermitidas} />
              </div>
              <ComandaOperationBar
                quantidadeItens={comandaSelecionada.itens.reduce((total, item) => total + item.quantidade, 0)}
                valorParcial={comandaSelecionada.total}
                disabled={!comandaAberta}
                onReview={() => dispatch({ tipo: "revisar" })}
              />
            </>
          )}
          {comandaSelecionada && operacao.etapa === "revisao" && (
            <div className="min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">
              <ComandaDetail
                comanda={comandaSelecionada}
                onClose={() => dispatch({ tipo: "voltar_produtos" })}
                onBackToManagement={voltarGerenciamento}
                onCancelada={() => {
                  voltarGerenciamento();
                  void atualizarComandas();
                }}
                onFechada={() => {
                  voltarGerenciamento();
                  void atualizarComandas();
                }}
                mutationsEnabled={mutacoesPermitidas}
              />
            </div>
          )}
        </main>
      )}

      <NovaComandaModal
        open={showNovaComanda}
        onClose={() => setShowNovaComanda(false)}
        onSuccess={abrirComandaNova}
      />
    </div>
  );
}

function CabecalhoOperacao({ comanda, onBack }: { comanda: ComandaAPI; onBack: () => void }) {
  const nomeCliente = comanda.cliente?.nome || comanda.identificador;

  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-border bg-surface px-3 py-2.5 sm:px-4">
      <Button variant="outline" onClick={onBack} className="h-9 shrink-0 border-gold/45 bg-gold/10 px-3 text-gold hover:border-gold hover:bg-gold/20 hover:text-gold">
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span className="sm:hidden">Voltar</span>
        <span className="hidden sm:inline">Voltar às comandas</span>
      </Button>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <p className="truncate text-sm font-semibold text-text-primary">{nomeCliente}</p>
          <Badge variant={comanda.status === "aberta" ? "success" : "secondary"} className="shrink-0">{comanda.status === "aberta" ? "Aberta" : comanda.status === "fechada" ? "Fechada" : "Cancelada"}</Badge>
        </div>
        <p className="truncate text-xs text-text-muted">Comanda: {comanda.identificador}</p>
      </div>
    </header>
  );
}

function AvisoComandaEncerrada({ onBack }: { onBack: () => void }) {
  return <div className="flex shrink-0 items-center justify-between gap-3 border-b border-danger/20 bg-danger/8 px-4 py-2 text-xs text-danger"><span>Esta comanda não está mais aberta. Não é possível adicionar novos produtos.</span><Button size="sm" variant="outline" onClick={onBack}>Voltar à lista</Button></div>;
}

function EstadoOperacao({ titulo, descricao, acao, onAcao }: { titulo: string; descricao: string; acao?: string; onAcao?: () => void }) {
  return <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center"><div className="flex size-12 items-center justify-center rounded-2xl border border-gold/15 bg-gold/5"><AlertCircle className="size-6 text-gold/50" aria-hidden="true" /></div><div><p className="text-sm font-medium text-text-primary">{titulo}</p><p className="mt-1 max-w-sm text-xs text-text-muted">{descricao}</p></div>{acao && onAcao && <Button variant="outline" size="sm" onClick={onAcao}>{acao}</Button>}</div>;
}
