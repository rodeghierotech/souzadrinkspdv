import type { TipoEstoque, TipoSaldoEstoque, UnidadeApresentacao } from "../../db/schema.postgres";
import { converterApresentacao } from "../domain/inventory";

export type ApresentacaoCadastro = {
  id?: number;
  nome: string;
  unidade: UnidadeApresentacao;
  fatorBase: number;
  precoCentavos?: number | null;
  ativo: boolean;
};

export function apresentacoesEditaveis<T extends ApresentacaoCadastro>(apresentacoes: T[]): T[] {
  return apresentacoes.filter((apresentacao) => apresentacao.ativo);
}

export function validarCadastroEstoque(input: {
  tipoEstoque: TipoEstoque;
  conteudoEmbalagemMl: number | null;
  volumeDoseMl: number | null;
  apresentacoes: ApresentacaoCadastro[];
}) {
  if (input.tipoEstoque === "liquido" && (!Number.isSafeInteger(input.conteudoEmbalagemMl) || (input.conteudoEmbalagemMl ?? 0) <= 0)) {
    throw new Error("Produto líquido exige conteúdo da embalagem em ml.");
  }
  if (input.volumeDoseMl !== null && (!Number.isSafeInteger(input.volumeDoseMl) || input.volumeDoseMl <= 0)) {
    throw new Error("Volume da dose deve ser um inteiro positivo em ml.");
  }
  const nomes = new Set<string>();
  for (const apresentacao of input.apresentacoes) {
    if (apresentacao.precoCentavos != null && (!Number.isSafeInteger(apresentacao.precoCentavos) || apresentacao.precoCentavos <= 0)) throw new Error("Preço da apresentação deve ser positivo em centavos inteiros seguros.");
    if (!apresentacao.nome.trim()) throw new Error("Nome da apresentação é obrigatório.");
    const nome = apresentacao.nome.trim().toLocaleLowerCase("pt-BR");
    if (nomes.has(nome)) throw new Error("Apresentação repetida.");
    nomes.add(nome);
    const tipoSaldo: TipoSaldoEstoque = ["ml", "litro", "dose"].includes(apresentacao.unidade) ? "volume_aberto_ml" : "unidades_fechadas";
    if (input.tipoEstoque !== "liquido" && tipoSaldo === "volume_aberto_ml") throw new Error("Apenas produto líquido aceita apresentação em volume.");
    converterApresentacao({ unidade: apresentacao.unidade, tipoSaldo, fatorBase: apresentacao.fatorBase }, 1);
    if (apresentacao.unidade === "dose" && apresentacao.ativo && input.volumeDoseMl !== apresentacao.fatorBase) {
      throw new Error("Dose ativa exige volume de dose igual ao fator de conversão.");
    }
  }
  return input;
}

export type ItemFichaCadastro = { ingredienteId: number; quantidadeMl?: number | null; quantidadeUnidades?: number | null };

export function validarFichaTecnica(
  produtoPreparadoId: number,
  itens: ItemFichaCadastro[],
  tiposProdutos: ReadonlyMap<number, string>,
) {
  if (tiposProdutos.get(produtoPreparadoId) !== "preparado") throw new Error("Ficha técnica exige produto preparado.");
  const vistos = new Set<number>();
  for (const item of itens) {
    if (!Number.isSafeInteger(item.ingredienteId) || item.ingredienteId <= 0) throw new Error("Ingrediente inválido.");
    if (item.ingredienteId === produtoPreparadoId) throw new Error("Produto não pode usar a si próprio como ingrediente.");
    if (vistos.has(item.ingredienteId)) throw new Error("Ingrediente repetido na ficha técnica.");
    vistos.add(item.ingredienteId);
    const tipo = tiposProdutos.get(item.ingredienteId);
    const temMl = item.quantidadeMl != null;
    const temUnidades = item.quantidadeUnidades != null;
    if (tipo !== "liquido" && tipo !== "unidade") throw new Error("Ingrediente da ficha deve ser bebida em ml ou produto por unidade.");
    if (temMl === temUnidades) throw new Error("Informe a quantidade em uma única unidade de medida.");
    if (tipo === "liquido" && (item.quantidadeMl == null || !Number.isSafeInteger(item.quantidadeMl) || item.quantidadeMl <= 0)) throw new Error("Bebida da ficha exige quantidade em ml.");
    if (tipo === "unidade" && (item.quantidadeUnidades == null || !Number.isSafeInteger(item.quantidadeUnidades) || item.quantidadeUnidades <= 0)) throw new Error("Ingrediente por unidade exige quantidade positiva.");
  }
  return itens;
}
