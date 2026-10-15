export type EtapaOperacaoComanda = "gerenciamento" | "produtos" | "revisao";

export interface EstadoOperacaoComanda {
  comandaId: number | null;
  etapa: EtapaOperacaoComanda;
}

export type AcaoOperacaoComanda =
  | { tipo: "abrir_produtos"; comandaId: number }
  | { tipo: "revisar" }
  | { tipo: "voltar_produtos" }
  | { tipo: "voltar_gerenciamento" };

export const estadoInicialOperacaoComanda: EstadoOperacaoComanda = {
  comandaId: null,
  etapa: "gerenciamento",
};

export function podeOperarComanda(status: "aberta" | "fechada" | "cancelada") {
  return status === "aberta";
}

export function reduzirOperacaoComanda(
  estado: EstadoOperacaoComanda,
  acao: AcaoOperacaoComanda,
): EstadoOperacaoComanda {
  switch (acao.tipo) {
    case "abrir_produtos":
      return { comandaId: acao.comandaId, etapa: "produtos" };
    case "revisar":
      return estado.comandaId ? { ...estado, etapa: "revisao" } : estado;
    case "voltar_produtos":
      return estado.comandaId ? { ...estado, etapa: "produtos" } : estadoInicialOperacaoComanda;
    case "voltar_gerenciamento":
      return estadoInicialOperacaoComanda;
  }
}
