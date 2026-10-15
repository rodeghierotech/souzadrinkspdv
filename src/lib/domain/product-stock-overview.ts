import type { ProdutoAPI } from "@/types";
import type { SaldoProduto } from "@/hooks/use-estoque";
import { obterStatusEstoque } from "./stock-status";

export type LinhaCatalogoEstoque = ProdutoAPI & {
  saldo: (SaldoProduto & { totalDisponivel: number }) | null;
};

const prioridadeStatus: Record<NonNullable<ReturnType<typeof obterStatusEstoque>>, number> = {
  sem_estoque: 0,
  baixo: 1,
  normal: 2,
};

export function ordenarLinhasCatalogoEstoque(linhas: LinhaCatalogoEstoque[]) {
  return linhas
    .map((linha, indice) => ({
      linha,
      indice,
      prioridade: linha.saldo ? prioridadeStatus[obterStatusEstoque(linha, linha.saldo) ?? "normal"] : 3,
    }))
    .sort((a, b) => a.prioridade - b.prioridade || a.indice - b.indice)
    .map(({ linha }) => linha);
}

export function projetarCatalogoEstoque(produtos: ProdutoAPI[], saldos: SaldoProduto[]) {
  const saldoPorId = new Map(saldos.map((saldo) => [saldo.id, saldo]));
  const linhas: LinhaCatalogoEstoque[] = produtos.map((produto) => {
    const saldo = saldoPorId.get(produto.id);
    if (!saldo) return { ...produto, saldo: null };
    const totalDisponivel = produto.tipoEstoque === "liquido"
      ? saldo.unidadesFechadas * (produto.conteudoEmbalagemMl ?? 0) + saldo.volumeAbertoMl
      : saldo.unidadesFechadas;
    return { ...produto, saldo: { ...saldo, totalDisponivel } };
  });

  const controlados = linhas.filter((linha) => linha.tipoEstoque === "unidade" || linha.tipoEstoque === "liquido");
  const status = controlados.map((linha) => linha.saldo ? obterStatusEstoque(linha, linha.saldo) : null);
  return {
    linhas,
    indicadores: {
      produtos: linhas.length,
      controlados: controlados.length,
      normais: status.filter((item) => item === "normal").length,
      baixos: status.filter((item) => item === "baixo").length,
      semEstoque: status.filter((item) => item === "sem_estoque").length,
    },
  };
}
