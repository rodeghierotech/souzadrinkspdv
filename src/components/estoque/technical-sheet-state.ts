export type EstadoFicha = { status: "loading" | "ready" | "error" };
export function estadoFicha(status: EstadoFicha["status"]): EstadoFicha { return { status }; }
export function podeEditarFicha(estado: EstadoFicha): boolean { return estado.status === "ready"; }
