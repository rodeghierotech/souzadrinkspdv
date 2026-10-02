"use client";

import { Wallet } from "lucide-react";
import { useCaixaAtual } from "@/hooks/use-caixa";
import { CashOpenForm } from "@/components/caixa/cash-open-form";
import { CashCloseForm } from "@/components/caixa/cash-close-form";
import { CashSummary } from "@/components/caixa/cash-summary";
import { dataOperacional } from "@/lib/domain/business-date";

export default function CaixaPage() {
  const { data, isLoading, error } = useCaixaAtual();
  const hoje = data?.dataOperacionalHoje ?? dataOperacional(new Date());
  return <div className="h-full overflow-y-auto p-5 space-y-5"><header className="flex items-center gap-2"><Wallet className="w-5 h-5 text-gold" /><h1 className="text-lg font-semibold">Caixa</h1></header>
    {isLoading && <p className="text-sm text-text-muted">Carregando caixa...</p>}
    {error && <p role="alert" className="text-sm text-danger">{error instanceof Error ? error.message : "Erro ao carregar caixa"}</p>}
    {!isLoading && !error && data && <><CashSummary caixa={data} />{data.caixaAnteriorAberto && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">Feche o caixa de {data.sessao.dataOperacional} antes de abrir o caixa de hoje.</p>}{data.sessao.status === "aberto" && <CashCloseForm caixa={data} />}</>}
    {!isLoading && !error && !data && <CashOpenForm dataOperacional={hoje} />}
  </div>;
}
