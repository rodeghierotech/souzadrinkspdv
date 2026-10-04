import path from "path";

const DEMO_FILENAME = "santa-adega-demo.db";

export function selecionarBancoDemo(demoDatabaseUrl: string | undefined, databaseUrl: string | undefined) {
  return demoDatabaseUrl?.trim() || databaseUrl?.trim() || `./${DEMO_FILENAME}`;
}

export function resolverBancoDemo(configurado: string | undefined, cwd = process.cwd()) {
  const bruto = configurado?.trim() || `./${DEMO_FILENAME}`;
  const resolvido = path.resolve(cwd, bruto);
  if (path.basename(resolvido).toLocaleLowerCase("en-US") !== DEMO_FILENAME) {
    throw new Error(`Reset demo recusado: o banco deve se chamar exatamente ${DEMO_FILENAME}.`);
  }
  return resolvido;
}
