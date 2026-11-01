type ComandaPesquisavel = {
  identificador: string;
  cliente?: { nome: string; telefone: string | null } | null;
};

function normalizarBusca(valor: string) {
  return valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
}

export function filtrarComandasAbertas<T extends ComandaPesquisavel>(comandas: readonly T[], busca: string): T[] {
  const termo = normalizarBusca(busca);
  if (!termo) return [...comandas];
  return comandas.filter((comanda) => [comanda.identificador, comanda.cliente?.nome, comanda.cliente?.telefone]
    .filter((valor): valor is string => Boolean(valor))
    .some((valor) => normalizarBusca(valor).includes(termo)));
}

export function limiteConsultaComandas(status: string, limiteSolicitado: string | null) {
  if (status === "aberta") return Math.min(Number(limiteSolicitado || "100"), 200);
  return Math.min(Number(limiteSolicitado || "100"), 200);
}
