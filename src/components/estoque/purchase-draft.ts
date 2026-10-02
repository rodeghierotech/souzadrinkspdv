export type TentativaCompra = { idempotencyKey: string; assinatura: string };

export function prepararTentativaCompra(payload: unknown, anterior: TentativaCompra | null, gerarChave: () => string): TentativaCompra {
  const assinatura = JSON.stringify(payload);
  if (anterior?.assinatura === assinatura) return anterior;
  return { idempotencyKey: gerarChave(), assinatura };
}

export function resultadoPertenceAoDraft(versaoEnviada: number, versaoAtual: number): boolean {
  return versaoEnviada === versaoAtual;
}
