import { formatarCentavos, type CaixaAtualAPI } from "@/hooks/use-caixa";

export function CashSummary({ caixa }: { caixa: NonNullable<CaixaAtualAPI> }) {
  const { sessao, totais } = caixa;
  const cards = [
    ["Vendido na sessão", totais.totalVendidoCentavos],
    ["Recebido na sessão", totais.totalRecebidoCentavos],
    ["Pendente da sessão", totais.totalPendenteSessaoCentavos],
    ["Dinheiro", totais.totalDinheiroCentavos],
    ["PIX", totais.totalPixCentavos],
    ["Cartão", totais.totalCartaoCentavos],
    ...(totais.totalSangriasCentavos ? [["Sangrias", totais.totalSangriasCentavos], ["Dinheiro físico", totais.dinheiroFisicoEsperadoCentavos]] as const : []),
    ...(sessao.status === "fechado" && sessao.valorEsperadoDinheiroCentavos != null && sessao.valorContadoCentavos != null ? [["Retirado", sessao.valorEsperadoDinheiroCentavos - sessao.valorContadoCentavos], ["Fica no caixa", sessao.valorContadoCentavos]] as const : []),
  ] as const;
  return <section aria-label="Resumo do caixa" className="space-y-3">
    <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">Caixa de {sessao.dataOperacional}</h2><span className={`rounded-full px-2 py-1 text-xs ${sessao.status === "aberto" ? "bg-green-500/10 text-green-400" : "bg-surface-hover text-text-muted"}`}>{sessao.status === "aberto" ? "Aberto" : "Fechado"}</span></div>
    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">{cards.map(([nome, valor]) => <div key={nome} className="rounded-xl border border-border bg-surface-elevated p-4"><p className="text-xs text-text-muted">{nome}</p><p className="mt-1 text-lg font-semibold">{formatarCentavos(valor)}</p></div>)}</div>
    <p className="text-xs text-text-muted">Fundo inicial: {formatarCentavos(sessao.fundoInicialCentavos)} · não contabilizado como venda ou recebimento.</p>
  </section>;
}
