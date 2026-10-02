import { formatarCentavos, type CaixaAtualAPI } from "@/hooks/use-caixa";

export function CashSummary({ caixa }: { caixa: NonNullable<CaixaAtualAPI> }) {
  const { sessao, totais } = caixa;
  const cards = [
    ["Fundo inicial", sessao.fundoInicialCentavos],
    ["Dinheiro líquido", totais.totalDinheiroCentavos],
    ["PIX", totais.totalPixCentavos],
    ["Cartão", totais.totalCartaoCentavos],
    ["Esperado em dinheiro", totais.valorEsperadoDinheiroCentavos],
  ] as const;
  return <section aria-label="Resumo do caixa" className="space-y-3">
    <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">Caixa de {sessao.dataOperacional}</h2><span className={`rounded-full px-2 py-1 text-xs ${sessao.status === "aberto" ? "bg-green-500/10 text-green-400" : "bg-surface-hover text-text-muted"}`}>{sessao.status === "aberto" ? "Aberto" : "Fechado"}</span></div>
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">{cards.map(([nome, valor]) => <div key={nome} className="rounded-xl border border-border bg-surface-elevated p-4"><p className="text-xs text-text-muted">{nome}</p><p className="mt-1 text-lg font-semibold">{formatarCentavos(valor)}</p></div>)}</div>
    {sessao.status === "fechado" && <div className="rounded-xl border border-border bg-surface-elevated p-4 text-sm space-y-1"><p>Contado: {formatarCentavos(sessao.valorContadoCentavos ?? 0)}</p><p>Diferença: {formatarCentavos(sessao.diferencaCentavos ?? 0)}</p>{sessao.observacaoFechamento && <p>Observação: {sessao.observacaoFechamento}</p>}</div>}
  </section>;
}
