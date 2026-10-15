"use client";

import { useState } from "react";
import type { DashboardV1 } from "@/lib/services/dashboard-service";
import { TrendingUp } from "lucide-react";
import { formatarMoedaDashboard } from "./dashboard-format";

type Props = Pick<DashboardV1, "serie"> & { granularidade: DashboardV1["periodo"]["granularidade"] };

export function DashboardRevenueChart({ serie, granularidade }: Props) {
  const [indiceEmFoco, setIndiceEmFoco] = useState<number | null>(null);
  const maior = Math.max(...serie.map((item) => item.totalCentavos), 1);
  const horario = granularidade === "hora";
  const passoRotulo = Math.max(1, Math.ceil(serie.length / 8));
  const pontoEmFoco = indiceEmFoco === null ? null : serie[indiceEmFoco];
  const pontos = serie.map((item, indice) => {
    const x = serie.length === 1 ? 50 : (indice / (serie.length - 1)) * 100;
    const y = 88 - (item.totalCentavos / maior) * 70;
    return `${x},${y}`;
  }).join(" ");
  return <section className="rounded-xl border border-border bg-surface-elevated p-4" aria-labelledby="grafico-faturamento">
    <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-2"><TrendingUp className="h-4 w-4 text-gold" /><div><h2 id="grafico-faturamento" className="text-sm font-semibold">Faturamento no período</h2><p className="text-xs text-text-secondary">{horario ? "Por horário" : "Por data"}</p></div></div>{pontoEmFoco ? <span className="rounded-md border border-gold/20 bg-gold/10 px-2 py-1 text-xs font-medium text-gold">{pontoEmFoco.label} · {formatarMoedaDashboard(pontoEmFoco.totalCentavos)}</span> : <span className="text-xs text-text-muted">Passe o cursor no gráfico</span>}</div>
    {serie.length ? <>
      <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-2">
        <div className="flex h-48 flex-col justify-between pb-5 text-right text-[10px] text-text-secondary"><span>{formatarMoedaDashboard(maior)}</span><span>{formatarMoedaDashboard(Math.round(maior / 2))}</span><span>R$ 0,00</span></div>
        <div className="min-w-0">
          <div className="h-48" role="img" aria-label={`Evolução do faturamento com ${serie.length} intervalo(s), incluindo intervalos sem vendas`}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible" onMouseLeave={() => setIndiceEmFoco(null)}>
              <line x1="0" y1="15" x2="100" y2="15" stroke="currentColor" className="text-border" strokeWidth="0.45" />
              <line x1="0" y1="50" x2="100" y2="50" stroke="currentColor" className="text-border" strokeWidth="0.45" />
              <line x1="0" y1="85" x2="100" y2="85" stroke="currentColor" className="text-border" strokeWidth="0.6" />
              {horario ? serie.map((item, indice) => {
                const largura = 100 / serie.length;
                const altura = (item.totalCentavos / maior) * 70;
                const alturaVisivel = Math.max(altura, 0.7);
                return <rect key={item.chave} x={indice * largura + largura * 0.13} y={85 - alturaVisivel} width={largura * 0.74} height={alturaVisivel} rx="0.8" className={indice === indiceEmFoco ? "fill-gold-light" : item.totalCentavos ? "fill-gold" : "fill-border"} tabIndex={0} onMouseEnter={() => setIndiceEmFoco(indice)} onFocus={() => setIndiceEmFoco(indice)} aria-label={`${item.label}: ${formatarMoedaDashboard(item.totalCentavos)}`}><title>{`${item.label}: ${formatarMoedaDashboard(item.totalCentavos)}`}</title></rect>;
              }) : <><polyline points={pontos} fill="none" stroke="currentColor" className="text-gold" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />{serie.map((item, indice) => {
                const x = serie.length === 1 ? 50 : (indice / (serie.length - 1)) * 100;
                const y = 88 - (item.totalCentavos / maior) * 70;
                return <circle key={item.chave} cx={x} cy={y} r="2" className={indice === indiceEmFoco ? "fill-gold-light" : "fill-gold"} tabIndex={0} onMouseEnter={() => setIndiceEmFoco(indice)} onFocus={() => setIndiceEmFoco(indice)} aria-label={`${item.label}: ${formatarMoedaDashboard(item.totalCentavos)}`}><title>{`${item.label}: ${formatarMoedaDashboard(item.totalCentavos)}`}</title></circle>;
              })}</>}
            </svg>
          </div>
          <div className="mt-2 grid grid-flow-col auto-cols-fr gap-1 overflow-hidden text-center text-[10px] text-text-secondary">{serie.map((item, indice) => <span key={item.chave} title={`${item.label}: ${formatarMoedaDashboard(item.totalCentavos)}`} className="truncate">{indice % passoRotulo === 0 || indice === serie.length - 1 ? item.label : ""}</span>)}</div>
        </div>
      </div>
    </> : <p className="py-14 text-center text-sm text-text-muted">Nenhuma venda concluída neste período.</p>}
  </section>;
}
