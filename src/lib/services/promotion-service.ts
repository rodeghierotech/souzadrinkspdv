/**
 * Promotion Service — lógica de validação e aplicação de promoções.
 *
 * Pode ser usado tanto no servidor (API routes) quanto no cliente
 * (via JSON serializado pela API /api/promocoes/ativas).
 *
 * REGRAS:
 * - Promoção só é válida se: ativo=true, dentro do range de datas, e
 *   (se horário configurado) dentro do range de horas.
 * - Nunca permite preço negativo — mínimo é R$ 0,01.
 * - Um produto recebe apenas a promoção de maior desconto (caso tenha múltiplas).
 */

export interface PromocaoAtiva {
  id: number;
  nome: string;
  tipo: "valor" | "percentual";
  valor: number;
  dataInicio: string;
  dataFim: string;
  horaInicio: string | null;
  horaFim: string | null;
  produtoIds: number[];
}

// ─── Validação temporal ───────────────────────────────────────────────────────

/**
 * Valida se uma promoção está ativa no momento exato fornecido.
 * Aceita um Date (para testes) ou usa new Date() (produção).
 */
export function isPromocaoValida(
  promo: PromocaoAtiva,
  agora: Date = new Date()
): boolean {
  if (!promo) return false;

  // Comparar datas como strings YYYY-MM-DD — evita ambiguidade de timezone
  const hoje = formatDateLocal(agora);

  if (hoje < promo.dataInicio || hoje > promo.dataFim) return false;

  // Se não tem restrição de horário, a promoção é válida o dia todo
  if (!promo.horaInicio || !promo.horaFim) return true;

  // Janelas que atravessam a meia-noite ainda não fazem parte do contrato.
  if (promo.horaInicio > promo.horaFim) return false;

  // Verificar horário
  const horaAtual = formatTimeLocal(agora);
  return horaAtual >= promo.horaInicio && horaAtual <= promo.horaFim;
}

// ─── Cálculo de preço com promoção ───────────────────────────────────────────

/**
 * Aplica uma promoção a um preço base e retorna o preço final.
 * Garante que o resultado nunca é negativo.
 * Usa Math.round com 2 casas decimais para evitar floating-point.
 */
export function aplicarPromocao(
  precoOriginal: number,
  promo: PromocaoAtiva
): { precoFinal: number; valorDesconto: number } {
  const resultado = aplicarPromocaoCentavos(Math.round(precoOriginal * 100), promo);
  return { precoFinal: resultado.precoFinalCentavos / 100, valorDesconto: resultado.descontoCentavos / 100 };
}

/** Cálculo monetário autoritativo; evita produtos intermediários fora de safe integer. */
export function aplicarPromocaoCentavos(precoCentavos: number, promo: PromocaoAtiva) {
  if (!Number.isSafeInteger(precoCentavos) || precoCentavos <= 0 || !Number.isFinite(promo.valor)) throw new RangeError("Preço e promoção inválidos.");
  let desconto: number;
  if (promo.tipo === "percentual") {
    const pontosBase = Math.round(Math.min(Math.max(promo.valor, 0), 100) * 100);
    desconto = Number((BigInt(precoCentavos) * BigInt(pontosBase) + BigInt(5000)) / BigInt(10000));
  } else {
    const valor = Math.round(Math.max(0, promo.valor) * 100);
    if (!Number.isSafeInteger(valor)) throw new RangeError("Desconto da promoção excede centavos seguros.");
    desconto = Math.min(valor, precoCentavos);
  }
  const precoFinalCentavos = Math.max(1, precoCentavos - desconto);
  return { precoFinalCentavos, descontoCentavos: precoCentavos - precoFinalCentavos };
}

/**
 * Dado um produtoId e uma lista de promoções ativas,
 * retorna a promoção com MAIOR desconto absoluto para esse produto.
 * Retorna null se não houver promoção válida agora.
 */
export function melhorPromocaoPara(
  produtoId: number,
  preco: number,
  promocoes: PromocaoAtiva[],
  agora: Date = new Date()
): PromocaoAtiva | null {
  const validas = promocoes.filter(
    (p) => p.produtoIds.includes(produtoId) && isPromocaoValida(p, agora)
  );

  if (validas.length === 0) return null;
  if (validas.length === 1) return validas[0];

  // Múltiplas promoções: escolher a que gera maior desconto absoluto
  return validas.reduce((melhor, atual) => {
    const descontoMelhor = aplicarPromocao(preco, melhor).valorDesconto;
    const descontoAtual = aplicarPromocao(preco, atual).valorDesconto;
    return descontoAtual > descontoMelhor ? atual : melhor;
  });
}

// ─── Helpers de formatação de data/hora local ─────────────────────────────────

const FUSO_OPERACIONAL = "America/Sao_Paulo";

function partesNoFuso(d: Date, campos: Intl.DateTimeFormatOptions) {
  return Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: FUSO_OPERACIONAL,
      hourCycle: "h23",
      ...campos,
    }).formatToParts(d).map((parte) => [parte.type, parte.value])
  );
}

/** Retorna "YYYY-MM-DD" no fuso operacional de São Paulo. */
export function formatDateLocal(d: Date): string {
  const partes = partesNoFuso(d, { year: "numeric", month: "2-digit", day: "2-digit" });
  return `${partes.year}-${partes.month}-${partes.day}`;
}

/** Retorna "HH:MM" no fuso operacional de São Paulo. */
export function formatTimeLocal(d: Date): string {
  const partes = partesNoFuso(d, { hour: "2-digit", minute: "2-digit" });
  return `${partes.hour}:${partes.minute}`;
}
