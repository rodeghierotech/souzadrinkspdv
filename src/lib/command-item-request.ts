import type { ConfirmacaoEstoque } from "./domain/inventory";

export type RascunhoItemComanda = {
  comandaId: number;
  produtoId: number;
  apresentacaoId?: number;
  quantidade: number;
  confirmacoes?: ConfirmacaoEstoque[];
  idempotencyKey?: string;
};
export type TentativaItemComanda = { assinatura: string; idempotencyKey: string; atualizadaEm: number };
export type TentativasItemComanda = Map<string, TentativaItemComanda>;

export function assinaturaItemComanda(rascunho: RascunhoItemComanda) {
  return JSON.stringify({ comandaId: rascunho.comandaId, produtoId: rascunho.produtoId, apresentacaoId: rascunho.apresentacaoId ?? null, quantidade: rascunho.quantidade });
}

export function limparTentativasItemComanda(tentativas: TentativasItemComanda, agora = Date.now(), ttlMs = 30 * 60_000, maximo = 50) {
  for (const [assinatura, tentativa] of tentativas) if (agora - tentativa.atualizadaEm > ttlMs) tentativas.delete(assinatura);
  if (tentativas.size > maximo) {
    const excedentes = [...tentativas.values()].sort((a, b) => a.atualizadaEm - b.atualizadaEm).slice(0, tentativas.size - maximo);
    for (const tentativa of excedentes) tentativas.delete(tentativa.assinatura);
  }
}

export function prepararTentativaItemComanda(
  rascunho: RascunhoItemComanda,
  tentativas: TentativasItemComanda,
  gerarChave: () => string = () => crypto.randomUUID(),
  agora = Date.now()
): TentativaItemComanda {
  limparTentativasItemComanda(tentativas, agora);
  const assinatura = assinaturaItemComanda(rascunho);
  const anterior = tentativas.get(assinatura);
  if (anterior) { anterior.atualizadaEm = agora; return anterior; }
  const tentativa = { assinatura, idempotencyKey: rascunho.idempotencyKey || gerarChave(), atualizadaEm: agora };
  tentativas.set(assinatura, tentativa);
  limparTentativasItemComanda(tentativas, agora);
  return tentativa;
}

export function concluirTentativaItemComanda(tentativas: TentativasItemComanda, concluida: TentativaItemComanda) {
  if (tentativas.get(concluida.assinatura)?.idempotencyKey === concluida.idempotencyKey) tentativas.delete(concluida.assinatura);
}

export class ErroItemComandaApi extends Error {
  readonly code?: string;
  readonly confirmacoes?: ConfirmacaoEstoque[];
  readonly idempotencyKey?: string;
  readonly status: number;
  constructor(payload: { error?: string; code?: string; confirmacoes?: ConfirmacaoEstoque[]; idempotencyKey?: string }, status: number) {
    super(payload.error || "Erro ao adicionar item");
    this.code = payload.code; this.confirmacoes = payload.confirmacoes; this.idempotencyKey = payload.idempotencyKey; this.status = status;
  }
}
