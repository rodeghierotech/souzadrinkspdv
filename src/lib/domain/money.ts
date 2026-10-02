import type { ValorCentavos } from "../../types";

function exigirInteiroNaoNegativo(valor: number, nome: string): void {
  if (!Number.isSafeInteger(valor) || valor < 0) {
    throw new RangeError(`${nome} deve ser um inteiro não negativo.`);
  }
}

function formatarReais(valorCentavos: ValorCentavos): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(valorCentavos / 100).replace(/\u00a0/g, " ");
}

export function dividirIgualmente(totalCentavos: ValorCentavos, partes: number): ValorCentavos[] {
  exigirInteiroNaoNegativo(totalCentavos, "O total");
  if (totalCentavos <= 0) {
    throw new RangeError("O total deve ser positivo para dividir em centavos.");
  }
  if (!Number.isSafeInteger(partes) || partes <= 0) {
    throw new RangeError("A quantidade de partes deve ser um inteiro positivo.");
  }
  if (totalCentavos < partes) {
    throw new RangeError("O total deve ter ao menos um centavo para cada parte.");
  }

  const valorBase = Math.floor(totalCentavos / partes);
  const resultado = Array<ValorCentavos>(partes).fill(valorBase);
  resultado[partes - 1] += totalCentavos - valorBase * partes;
  return resultado;
}

export function validarRateio(totalCentavos: ValorCentavos, partes: ValorCentavos[]): void {
  exigirInteiroNaoNegativo(totalCentavos, "O total");
  if (partes.length === 0) {
    throw new RangeError("O rateio precisa ter ao menos uma parte positiva.");
  }
  if (partes.some((parte) => !Number.isSafeInteger(parte) || parte <= 0)) {
    throw new RangeError("Todas as partes do rateio devem ser inteiros positivos.");
  }

  const totalRateado = partes.reduce((soma, parte) => soma + parte, 0);
  if (!Number.isSafeInteger(totalRateado) || totalRateado !== totalCentavos) {
    throw new RangeError(`O rateio deve totalizar ${formatarReais(totalCentavos)}.`);
  }
}
