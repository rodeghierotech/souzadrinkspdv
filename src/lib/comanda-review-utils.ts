type ItemComandaComApresentacao = {
  apresentacaoId?: number | null;
  produto: {
    apresentacoes?: Array<{ id: number; nome: string }>;
  };
};

export function rotuloApresentacaoComanda(item: ItemComandaComApresentacao) {
  if (!item.apresentacaoId) return "Preço padrão";

  return item.produto.apresentacoes?.find((apresentacao) => apresentacao.id === item.apresentacaoId)?.nome ?? "Preço padrão";
}
