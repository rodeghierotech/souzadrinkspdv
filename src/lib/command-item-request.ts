import type { ConfirmacaoEstoque } from "./domain/inventory";

export type RascunhoItemComanda = {
  comandaId: number;
  produtoId: number;
  apresentacaoId?: number;
  quantidade: number;
  confirmacoes?: ConfirmacaoEstoque[];
  idempotencyKey?: string;
};
export type TentativaItemComanda = { assinatura: string; idempotencyKey: string };

export function prepararTentativaItemComanda(
  rascunho: RascunhoItemComanda,
  anterior: TentativaItemComanda | null,
  gerarChave: () => string = () => crypto.randomUUID()
): TentativaItemComanda {
  const assinatura = JSON.stringify({ comandaId: rascunho.comandaId, produtoId: rascunho.produtoId, apresentacaoId: rascunho.apresentacaoId ?? null, quantidade: rascunho.quantidade });
  if (anterior?.assinatura === assinatura) return anterior;
  return { assinatura, idempotencyKey: rascunho.idempotencyKey || gerarChave() };
}

export function concluirTentativaItemComanda(atual: TentativaItemComanda | null, idempotencyKey: string) {
  return atual?.idempotencyKey === idempotencyKey ? null : atual;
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
