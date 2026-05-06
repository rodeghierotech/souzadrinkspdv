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
  const base = Math.round(precoOriginal * 100) / 100;

  let valorDesconto: number;

  if (promo.tipo === "percentual") {
    const pct = Math.min(Math.max(promo.valor, 0), 100);
    valorDesconto = Math.round(base * pct) / 100;
  } else {
    // tipo === "valor"
    valorDesconto = Math.min(Math.round(promo.valor * 100) / 100, base);
  }

  const precoFinal = Math.max(
    Math.round((base - valorDesconto) * 100) / 100,
    0.01 // nunca negativo nem zero
  );

  return { precoFinal, valorDesconto: Math.round((base - precoFinal) * 100) / 100 };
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

/** Retorna "YYYY-MM-DD" no fuso local da máquina */
export function formatDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Retorna "HH:MM" no fuso local da máquina */
export function formatTimeLocal(d: Date): string {
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${h}:${min}`;
}
