import type { ProdutoApresentacao, TipoSaldoEstoque } from "../../db/schema";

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

function exigirInteiroNaoNegativo(valor: number, nome: string): void {
  if (!Number.isSafeInteger(valor) || valor < 0) {
    throw new RangeError(`${nome} deve ser um inteiro não negativo.`);
  }
}

function exigirInteiroPositivo(valor: number, nome: string): void {
  if (!Number.isSafeInteger(valor) || valor <= 0) {
    throw new RangeError(`${nome} deve ser um inteiro positivo.`);
  }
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

  const convertido = apresentacao.fatorBase * quantidade;
  if (!Number.isSafeInteger(convertido)) {
    throw new RangeError("A quantidade convertida excede o limite de inteiro seguro.");
  }
  return convertido;
}

export function planejarConsumoEstoque(input: PlanejarConsumoEstoqueInput): PlanoEstoque {
  exigirProdutoId(input.produtoId);
  exigirInteiroNaoNegativo(input.unidadesFechadas, "O saldo de unidades fechadas");
  const movimentos: MovimentoEstoquePlanejado[] = [];
  const confirmacoes: ConfirmacaoEstoque[] = [];

  if (input.modo === "unidades") {
    exigirInteiroPositivo(input.consumoUnidades, "O consumo em unidades");
    const saldoFinal = input.unidadesFechadas - input.consumoUnidades;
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

  exigirInteiroNaoNegativo(input.volumeAbertoMl, "O saldo de volume aberto");
  exigirInteiroPositivo(input.consumoMl, "O consumo em ml");
  exigirInteiroPositivo(input.embalagemMl, "O volume da embalagem");

  const deficitInicial = Math.max(0, input.consumoMl - input.volumeAbertoMl);
  const quantidadeEmbalagens = Math.min(
    input.unidadesFechadas,
    Math.ceil(deficitInicial / input.embalagemMl),
  );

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
        quantidadeBase: quantidadeEmbalagens * input.embalagemMl,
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

  const volumeDisponivel = input.volumeAbertoMl + quantidadeEmbalagens * input.embalagemMl;
  const deficitFinal = Math.max(0, input.consumoMl - volumeDisponivel);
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
      unidadesFechadas: input.unidadesFechadas - quantidadeEmbalagens,
      volumeAbertoMl: volumeDisponivel - input.consumoMl,
    },
  };
}
