import type { ProdutoApresentacao, TipoSaldoEstoque } from "../../db/schema.postgres";

type TipoMovimentoConsumo = "venda" | "consumo_ficha";

export type PlanejarConsumoEstoqueInput =
  | {
      produtoId: number;
      modo: "unidades";
      unidadesFechadas: number;
      consumoUnidades: number;
      permitirNegativo: boolean;
      tipoMovimentoConsumo: TipoMovimentoConsumo;
    }
  | {
      produtoId: number;
      modo: "volume";
      unidadesFechadas: number;
      volumeAbertoMl: number;
      consumoMl: number;
      embalagemMl: number;
      confirmarAbertura: boolean;
      permitirNegativo: boolean;
      tipoMovimentoConsumo: TipoMovimentoConsumo;
    };

export type MovimentoEstoquePlanejado = {
  produtoId: number;
  tipoSaldo: TipoSaldoEstoque;
  quantidadeBase: number;
  tipoMovimento: TipoMovimentoConsumo | "abertura_embalagem";
};

export type ConfirmacaoEstoque =
  | { tipo: "abrir_embalagem"; produtoId: number; quantidadeEmbalagens: number }
  | { tipo: "estoque_negativo"; produtoId: number; tipoSaldo: TipoSaldoEstoque; deficitBase: number };

export type PlanoEstoque = {
  movimentos: MovimentoEstoquePlanejado[];
  confirmacoes: ConfirmacaoEstoque[];
  saldoFinal: { unidadesFechadas: number; volumeAbertoMl: number };
};

function exigirInteiroSeguro(valor: number, nome: string): void {
  if (!Number.isSafeInteger(valor)) {
    throw new RangeError(`${nome} deve ser um inteiro seguro.`);
  }
}

function exigirInteiroNaoNegativo(valor: number, nome: string): void {
  exigirInteiroSeguro(valor, nome);
  if (valor < 0) {
    throw new RangeError(`${nome} deve ser um inteiro não negativo.`);
  }
}

function exigirInteiroPositivo(valor: number, nome: string): void {
  exigirInteiroSeguro(valor, nome);
  if (valor <= 0) {
    throw new RangeError(`${nome} deve ser um inteiro positivo.`);
  }
}

function resultadoSeguro(valor: number, operacao: string): number {
  if (!Number.isSafeInteger(valor)) {
    throw new RangeError(`O resultado de ${operacao} excede o limite de inteiro seguro.`);
  }
  return valor;
}

function somarSeguro(a: number, b: number, operacao: string): number {
  return resultadoSeguro(a + b, operacao);
}

function subtrairSeguro(a: number, b: number, operacao: string): number {
  return resultadoSeguro(a - b, operacao);
}

function multiplicarSeguro(a: number, b: number, operacao: string): number {
  return resultadoSeguro(a * b, operacao);
}

function exigirProdutoId(produtoId: number): void {
  exigirInteiroPositivo(produtoId, "O produtoId");
}

export function converterApresentacao(
  apresentacao: Pick<ProdutoApresentacao, "unidade" | "tipoSaldo" | "fatorBase">,
  quantidade: number,
): number {
  exigirInteiroPositivo(quantidade, "A quantidade");
  exigirInteiroPositivo(apresentacao.fatorBase, "O fatorBase");

  const unidadeEmVolume = ["ml", "litro", "dose"].includes(apresentacao.unidade);
  const saldoEsperado: TipoSaldoEstoque = unidadeEmVolume ? "volume_aberto_ml" : "unidades_fechadas";
  if (apresentacao.tipoSaldo !== saldoEsperado) {
    throw new RangeError(`A unidade ${apresentacao.unidade} não corresponde ao tipo de saldo ${apresentacao.tipoSaldo}.`);
  }
  if ((apresentacao.unidade === "ml" || apresentacao.unidade === "unidade") && apresentacao.fatorBase !== 1) {
    throw new RangeError(`A unidade ${apresentacao.unidade} deve usar fatorBase 1.`);
  }
  if (apresentacao.unidade === "litro" && apresentacao.fatorBase !== 1000) {
    throw new RangeError("A unidade litro deve usar fatorBase 1000.");
  }

  return multiplicarSeguro(apresentacao.fatorBase, quantidade, "a conversão da apresentação");
}

export function planejarConsumoEstoque(input: PlanejarConsumoEstoqueInput): PlanoEstoque {
  exigirProdutoId(input.produtoId);
  exigirInteiroSeguro(input.unidadesFechadas, "O saldo de unidades fechadas");
  const movimentos: MovimentoEstoquePlanejado[] = [];
  const confirmacoes: ConfirmacaoEstoque[] = [];

  if (input.modo === "unidades") {
    exigirInteiroPositivo(input.consumoUnidades, "O consumo em unidades");
    const saldoFinal = subtrairSeguro(input.unidadesFechadas, input.consumoUnidades, "o saldo de unidades fechadas");
    movimentos.push({
      produtoId: input.produtoId,
      tipoSaldo: "unidades_fechadas",
      quantidadeBase: -input.consumoUnidades,
      tipoMovimento: input.tipoMovimentoConsumo,
    });
    if (saldoFinal < 0 && !input.permitirNegativo) {
      confirmacoes.push({
        tipo: "estoque_negativo",
        produtoId: input.produtoId,
        tipoSaldo: "unidades_fechadas",
        deficitBase: -saldoFinal,
      });
    }
    return { movimentos, confirmacoes, saldoFinal: { unidadesFechadas: saldoFinal, volumeAbertoMl: 0 } };
  }

  exigirInteiroSeguro(input.volumeAbertoMl, "O saldo de volume aberto");
  exigirInteiroPositivo(input.consumoMl, "O consumo em ml");
  exigirInteiroPositivo(input.embalagemMl, "O volume da embalagem");

  const deficitInicial = input.consumoMl > input.volumeAbertoMl
    ? subtrairSeguro(input.consumoMl, input.volumeAbertoMl, "o déficit de volume")
    : 0;
  const embalagensDisponiveis = Math.max(0, input.unidadesFechadas);
  const quantidadeEmbalagens = Math.min(
    embalagensDisponiveis,
    Math.ceil(deficitInicial / input.embalagemMl),
  );
  const volumeEmbalagens = multiplicarSeguro(quantidadeEmbalagens, input.embalagemMl, "o volume das embalagens abertas");
  const volumeDisponivel = somarSeguro(input.volumeAbertoMl, volumeEmbalagens, "a soma do volume disponível");
  const saldoFinalUnidades = subtrairSeguro(input.unidadesFechadas, quantidadeEmbalagens, "o saldo de unidades fechadas");
  const saldoFinalVolume = subtrairSeguro(volumeDisponivel, input.consumoMl, "o saldo de volume aberto");

  if (quantidadeEmbalagens > 0) {
    movimentos.push(
      {
        produtoId: input.produtoId,
        tipoSaldo: "unidades_fechadas",
        quantidadeBase: -quantidadeEmbalagens,
        tipoMovimento: "abertura_embalagem",
      },
      {
        produtoId: input.produtoId,
        tipoSaldo: "volume_aberto_ml",
        quantidadeBase: volumeEmbalagens,
        tipoMovimento: "abertura_embalagem",
      },
    );
    if (!input.confirmarAbertura) {
      confirmacoes.push({
        tipo: "abrir_embalagem",
        produtoId: input.produtoId,
        quantidadeEmbalagens,
      });
    }
  }

  const deficitFinal = saldoFinalVolume < 0 ? -saldoFinalVolume : 0;
  if (deficitFinal > 0 && !input.permitirNegativo) {
    confirmacoes.push({
      tipo: "estoque_negativo",
      produtoId: input.produtoId,
      tipoSaldo: "volume_aberto_ml",
      deficitBase: deficitFinal,
    });
  }
  movimentos.push({
    produtoId: input.produtoId,
    tipoSaldo: "volume_aberto_ml",
    quantidadeBase: -input.consumoMl,
    tipoMovimento: input.tipoMovimentoConsumo,
  });

  return {
    movimentos,
    confirmacoes,
    saldoFinal: {
      unidadesFechadas: saldoFinalUnidades,
      volumeAbertoMl: saldoFinalVolume,
    },
  };
}
