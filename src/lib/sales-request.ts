import { gerarUuidSeguro } from "./browser-safe";

export type TentativaVenda<T extends object> = {
  assinatura: string;
  variaveis: T & { idempotencyKey: string };
};

function snapshot<T>(valor: T): T {
  return JSON.parse(JSON.stringify(valor)) as T;
}

/**
 * Congela as variáveis antes do primeiro envio e conserva a chave enquanto o
 * mesmo rascunho for repetido. A chave é aleatória, nunca derivada da compra.
 */
export function prepararTentativaVenda<T extends object>(
  rascunho: T,
  anterior: TentativaVenda<T> | null,
  gerarChave: () => string = gerarUuidSeguro
): TentativaVenda<T> {
  const assinatura = JSON.stringify(rascunho);
  if (anterior?.assinatura === assinatura) return anterior;

  return {
    assinatura,
    variaveis: { ...snapshot(rascunho), idempotencyKey: gerarChave() },
  };
}
