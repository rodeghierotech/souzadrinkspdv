import type { DespesaAPI } from "@/hooks/use-financeiro";

export type ValoresDespesa = {
  descricao: string;
  categoria: string;
  valor: string;
  data: string;
};

export function valoresIniciaisDespesa(editar: DespesaAPI | null, dataPadrao: string): ValoresDespesa {
  return {
    descricao: editar?.descricao ?? "",
    categoria: editar?.categoria ?? "",
    valor: editar ? (editar.valorCentavos / 100).toFixed(2).replace(".", ",") : "",
    data: editar?.data ?? dataPadrao,
  };
}

export function adquirirTravaEnvioDespesa(trava: { current: boolean }): boolean {
  if (trava.current) return false;
  trava.current = true;
  return true;
}

export function liberarTravaEnvioDespesa(trava: { current: boolean }): void {
  trava.current = false;
}
