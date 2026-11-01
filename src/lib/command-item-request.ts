import { gerarUuidSeguro } from "./browser-safe";
import type { ConfirmacaoEstoque } from "./domain/inventory";

export type RascunhoItemComanda = {
  comandaId: number;
  produtoId: number;
  apresentacaoId?: number;
  geloNovo?: boolean;
  quantidade: number;
  confirmacoes?: ConfirmacaoEstoque[];
  idempotencyKey?: string;
};
export type TentativaItemComanda = { assinatura: string; idempotencyKey: string; atualizadaEm: number };
export type TentativasItemComanda = Map<string, TentativaItemComanda>;

export function assinaturaItemComanda(rascunho: RascunhoItemComanda) {
  return JSON.stringify({ comandaId: rascunho.comandaId, produtoId: rascunho.produtoId, apresentacaoId: rascunho.apresentacaoId ?? null, geloNovo: rascunho.geloNovo ?? null, quantidade: rascunho.quantidade });
}

export function limparTentativasItemComanda(tentativas: TentativasItemComanda, agora = Date.now(), ttlMs = 30 * 60_000) {
  for (const [assinatura, tentativa] of tentativas) if (agora - tentativa.atualizadaEm > ttlMs) tentativas.delete(assinatura);
}

export function urlRemocaoConsumoComanda(comandaId: number, lancamentoId: number) {
  if (!Number.isSafeInteger(comandaId) || comandaId <= 0 || !Number.isSafeInteger(lancamentoId) || lancamentoId <= 0) throw new RangeError("Comanda e lançamento devem ser inteiros positivos.");
  return `/api/comandas/${comandaId}/items?lancamentoId=${lancamentoId}&removeAll=true`;
}

export function prepararTentativaItemComanda(
  rascunho: RascunhoItemComanda,
  tentativas: TentativasItemComanda,
  gerarChave: () => string = gerarUuidSeguro,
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
