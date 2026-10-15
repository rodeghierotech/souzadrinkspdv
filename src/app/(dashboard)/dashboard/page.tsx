"use client";

import { useState } from "react";
import Link from "next/link";
import { BarChart3, ClipboardList, ReceiptText, ShoppingCart, TrendingUp, WalletCards, Zap } from "lucide-react";
import type { DashboardPeriodInput } from "@/lib/domain/dashboard-period";
import { useDashboard } from "@/hooks/use-dashboard";
import { Button } from "@/components/ui/button";
import { DashboardMetricCard } from "@/components/dashboard/dashboard-metric-card";
import { DashboardOperationalAlerts } from "@/components/dashboard/dashboard-operational-alerts";
import { DashboardPaymentDistribution } from "@/components/dashboard/dashboard-payment-distribution";
import { DashboardPeriodFilter } from "@/components/dashboard/dashboard-period-filter";
import { DashboardRecentSales } from "@/components/dashboard/dashboard-recent-sales";
import { DashboardRevenueChart } from "@/components/dashboard/dashboard-revenue-chart";
import { DashboardTopProducts } from "@/components/dashboard/dashboard-top-products";
import { formatarMoedaDashboard } from "@/components/dashboard/dashboard-format";

export default function DashboardPage() {
  const [periodo, setPeriodo] = useState<DashboardPeriodInput>({ periodo: "hoje" });
  const { data, isLoading, isFetching, error } = useDashboard(periodo);

  if (isLoading) return <div className="p-5 text-sm text-text-muted">Carregando dashboard...</div>;
  if (error || !data) return <div className="p-5 text-sm text-danger">{error instanceof Error ? error.message : "Não foi possível carregar o dashboard."}</div>;

  return <main className="h-full overflow-y-auto bg-surface/50 p-4 sm:p-5">
    <div className="mx-auto max-w-[1600px] space-y-5 pb-8">
      <header className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex items-start gap-3">
          <span className="rounded-xl border border-gold/20 bg-gold/10 p-2.5 text-gold"><BarChart3 className="h-5 w-5" aria-hidden="true" /></span>
          <div><h1 className="text-xl font-semibold tracking-tight">Dashboard</h1><p className="mt-0.5 text-sm text-text-muted">Acompanhe as vendas, recebimentos e prioridades da operação.</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DashboardPeriodFilter valor={periodo} onChange={setPeriodo} />
          <Button asChild variant="outline" size="sm"><Link href="/pdv?novaComanda=1"><ClipboardList className="h-3.5 w-3.5" />Nova comanda</Link></Button>
          <Button asChild size="sm"><Link href="/pdv/rapido"><Zap className="h-3.5 w-3.5" />Venda rápida</Link></Button>
        </div>
      </header>
      <p className="-mt-2 text-xs text-text-muted">Período: {data.periodo.inicio} a {data.periodo.fim}{isFetching ? " · atualizando..." : ""}</p>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Indicadores do dashboard">
        <DashboardMetricCard titulo="Faturamento" valor={formatarMoedaDashboard(data.metricas.faturamento.valorCentavos)} descricao="Consumos concluídos" comparacao={data.metricas.faturamento.comparacaoPercentual} href="/caixa" icone={TrendingUp} />
        <DashboardMetricCard titulo="Operações de venda" valor={String(data.metricas.quantidadeVendas.valor)} descricao="Lançamentos concluídos" comparacao={data.metricas.quantidadeVendas.comparacaoPercentual} href="/caixa" icone={ShoppingCart} />
        <DashboardMetricCard titulo="Ticket médio" valor={data.metricas.ticketMedio.valorCentavos === null ? "—" : formatarMoedaDashboard(data.metricas.ticketMedio.valorCentavos)} descricao="Valor médio por operação" comparacao={data.metricas.ticketMedio.comparacaoPercentual} href="/caixa" icone={WalletCards} />
        <DashboardMetricCard titulo="Comandas abertas" valor={String(data.comandas.abertas)} descricao={`${formatarMoedaDashboard(data.comandas.saldoPendenteCentavos)} pendente`} href="/pdv" icone={ReceiptText} />
      </section>
      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.85fr)]"><DashboardRevenueChart serie={data.serie} granularidade={data.periodo.granularidade} /><DashboardPaymentDistribution recebimentos={data.recebimentos} /></section>
      <section className="grid gap-4 xl:grid-cols-2"><DashboardTopProducts produtos={data.topProdutos} /><DashboardOperationalAlerts comandas={data.comandas} alertasEstoque={data.alertasEstoque} /></section>
      <DashboardRecentSales vendas={data.ultimasVendas} />
    </div>
  </main>;
}
