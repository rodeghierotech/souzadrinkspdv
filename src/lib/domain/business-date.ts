const FUSO_OPERACIONAL = "America/Sao_Paulo";

export function dataOperacional(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError("A data informada é inválida.");
  }

  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_OPERACIONAL,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const campos = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
  return `${campos.year}-${campos.month}-${campos.day}`;
}
