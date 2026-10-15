const TIME_ZONE = "America/Sao_Paulo";
const DAY_MS = 24 * 60 * 60 * 1000;

export type DashboardPeriodPreset = "hoje" | "ontem" | "7d" | "30d" | "personalizado";
export type DashboardPeriodInput = {
  periodo?: DashboardPeriodPreset;
  inicio?: string;
  fim?: string;
};
export type DashboardInterval = {
  inicio: Date;
  fim: Date;
  inicioData: string;
  fimData: string;
};
export type DashboardPeriod = {
  preset: DashboardPeriodPreset;
  current: DashboardInterval;
  previous: DashboardInterval;
  granularidade: "hora" | "dia" | "semana";
};

export class DashboardPeriodError extends Error {}

function partesEmSaoPaulo(data: Date) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(data);
  const campos = Object.fromEntries(partes.map((parte) => [parte.type, parte.value]));
  return {
    ano: Number(campos.year),
    mes: Number(campos.month),
    dia: Number(campos.day),
    hora: Number(campos.hour),
    minuto: Number(campos.minute),
    segundo: Number(campos.second),
  };
}

function chaveData({ ano, mes, dia }: { ano: number; mes: number; dia: number }) {
  return `${ano.toString().padStart(4, "0")}-${mes.toString().padStart(2, "0")}-${dia.toString().padStart(2, "0")}`;
}

function deslocarData(chave: string, dias: number) {
  const [ano, mes, dia] = chave.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

function validarData(chave: string, campo: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(chave)) throw new DashboardPeriodError(`${campo} deve usar o formato AAAA-MM-DD.`);
  const [ano, mes, dia] = chave.split("-").map(Number);
  const teste = new Date(Date.UTC(ano, mes - 1, dia));
  if (teste.getUTCFullYear() !== ano || teste.getUTCMonth() !== mes - 1 || teste.getUTCDate() !== dia) throw new DashboardPeriodError(`${campo} inválido.`);
}

function offsetEmSaoPaulo(data: Date) {
  const partes = partesEmSaoPaulo(data);
  const comoUtc = Date.UTC(partes.ano, partes.mes - 1, partes.dia, partes.hora, partes.minuto, partes.segundo);
  return comoUtc - data.getTime();
}

function inicioLocal(chave: string) {
  validarData(chave, "Data");
  const [ano, mes, dia] = chave.split("-").map(Number);
  const referencia = Date.UTC(ano, mes - 1, dia, 0, 0, 0);
  let instante = new Date(referencia - offsetEmSaoPaulo(new Date(referencia)));
  instante = new Date(referencia - offsetEmSaoPaulo(instante));
  return instante;
}

function intervalo(inicioData: string, inicio: Date, fim: Date): DashboardInterval {
  return { inicio, fim, inicioData, fimData: chaveData(partesEmSaoPaulo(new Date(fim.getTime() - 1))) };
}

function anteriorDo(atual: DashboardInterval): DashboardInterval {
  const duracao = atual.fim.getTime() - atual.inicio.getTime();
  const fim = atual.inicio;
  const inicio = new Date(fim.getTime() - duracao);
  return intervalo(chaveData(partesEmSaoPaulo(inicio)), inicio, fim);
}

export function parseDashboardPeriod(input: DashboardPeriodInput = {}, agora = new Date()): DashboardPeriod {
  const preset = input.periodo ?? "hoje";
  const hoje = chaveData(partesEmSaoPaulo(agora));
  const inicioHoje = inicioLocal(hoje);

  if (preset === "hoje") {
    const current = intervalo(hoje, inicioHoje, agora);
    const ontem = deslocarData(hoje, -1);
    const fimOntemMesmoHorario = new Date(agora.getTime() - DAY_MS);
    const previous = intervalo(ontem, inicioLocal(ontem), fimOntemMesmoHorario);
    return { preset, current, previous, granularidade: "hora" };
  }

  if (preset === "ontem") {
    const inicioData = deslocarData(hoje, -1);
    const current = intervalo(inicioData, inicioLocal(inicioData), inicioHoje);
    return { preset, current, previous: anteriorDo(current), granularidade: "hora" };
  }

  if (preset === "7d" || preset === "30d") {
    const dias = preset === "7d" ? 7 : 30;
    const inicioData = deslocarData(hoje, -(dias - 1));
    const current = intervalo(inicioData, inicioLocal(inicioData), agora);
    return { preset, current, previous: anteriorDo(current), granularidade: "dia" };
  }

  if (preset !== "personalizado") throw new DashboardPeriodError("Período inválido.");
  if (!input.inicio || !input.fim) throw new DashboardPeriodError("Período personalizado exige data de início e fim.");
  validarData(input.inicio, "Data de início");
  validarData(input.fim, "Data de fim");
  if (input.inicio > input.fim) throw new DashboardPeriodError("A data de início não pode ser posterior à data de fim.");
  const fimExclusivo = inicioLocal(deslocarData(input.fim, 1));
  const current = intervalo(input.inicio, inicioLocal(input.inicio), fimExclusivo);
  const dias = Math.ceil((current.fim.getTime() - current.inicio.getTime()) / DAY_MS);
  return { preset, current, previous: anteriorDo(current), granularidade: dias > 31 ? "semana" : "dia" };
}

export function dataOperacionalDashboard(data: Date) {
  return chaveData(partesEmSaoPaulo(data));
}

export function horaOperacionalDashboard(data: Date) {
  return partesEmSaoPaulo(data).hora;
}

export function dashboardPeriodFromSearchParams(params: URLSearchParams): DashboardPeriodInput {
  const periodo = params.get("periodo") ?? undefined;
  if (periodo && !["hoje", "ontem", "7d", "30d", "personalizado"].includes(periodo)) {
    throw new DashboardPeriodError("Período inválido.");
  }
  return {
    periodo: periodo as DashboardPeriodPreset | undefined,
    inicio: params.get("inicio") ?? undefined,
    fim: params.get("fim") ?? undefined,
  };
}
