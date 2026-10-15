type CryptoUuidApi = Pick<Crypto, "randomUUID" | "getRandomValues">;

type FontesUuid = {
  crypto?: Partial<CryptoUuidApi> | null;
  now?: () => number;
  random?: () => number;
};

let contadorFallback = 0;

function uuidV4(bytes: Uint8Array) {
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function uuidLocal(now: () => number, random: () => number) {
  contadorFallback += 1;
  const bytes = new Uint8Array(16);
  let semente = `${now().toString(16)}${contadorFallback.toString(16)}${random().toString(16).slice(2)}`;
  while (semente.length < 32) semente += Math.floor(random() * 0x100000000).toString(16).padStart(8, "0");
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = Number.parseInt(semente.slice(i * 2, i * 2 + 2), 16) || 0;
  return uuidV4(bytes);
}

/** Gera UUID browser-safe, recorrendo a fontes locais apenas se o navegador não expuser Web Crypto. */
export function gerarUuidSeguro(fontes: FontesUuid = {}) {
  let cryptoApi = fontes.crypto;
  if (cryptoApi === undefined) {
    try { cryptoApi = globalThis.crypto; } catch { cryptoApi = undefined; }
  }

  try {
    if (typeof cryptoApi?.randomUUID === "function") return cryptoApi.randomUUID();
  } catch { /* tenta a próxima fonte */ }

  try {
    if (typeof cryptoApi?.getRandomValues === "function") {
      const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
      return uuidV4(bytes);
    }
  } catch { /* tenta o fallback local */ }

  const now = fontes.now ?? Date.now;
  const random = fontes.random ?? Math.random;
  return uuidLocal(now, random);
}

const ERROS_TECNICOS = /^(?:(?:http\s*)?\d{3}(?:\s+.*)?|internal server error|bad gateway|service unavailable|gateway timeout|erro interno)$/i;

/** Escolhe a mensagem legível retornada pela API; respostas inválidas usam o fallback do fluxo. */
export function mensagemErroHttp(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object") {
    const resposta = payload as { error?: unknown; message?: unknown };
    for (const valor of [resposta.error, resposta.message]) {
      if (typeof valor === "string" && valor.trim() && !ERROS_TECNICOS.test(valor.trim())) return valor.trim();
    }
  }
  return fallback;
}

export async function lerJsonHttp(response: Pick<Response, "json">): Promise<Record<string, any>> {
  try {
    const payload: unknown = await response.json();
    return payload && typeof payload === "object" && !Array.isArray(payload)
      ? payload as Record<string, any>
      : {};
  } catch {
    return {};
  }
}
