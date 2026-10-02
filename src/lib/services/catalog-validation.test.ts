import assert from "node:assert/strict";
import test from "node:test";
import { apresentacoesEditaveis, validarCadastroEstoque, validarFichaTecnica } from "./catalog-validation";

test("líquido exige conteúdo da embalagem e dose ativa exige volume configurado", () => {
  assert.throws(() => validarCadastroEstoque({ tipoEstoque: "liquido", conteudoEmbalagemMl: null, volumeDoseMl: null, apresentacoes: [] }), /embalagem/i);
  assert.throws(() => validarCadastroEstoque({ tipoEstoque: "liquido", conteudoEmbalagemMl: 1000, volumeDoseMl: null, apresentacoes: [{ nome: "Dose", unidade: "dose", fatorBase: 50, ativo: true }] }), /dose/i);
});

test("editor recebe somente apresentações ativas, sem reativar histórico", () => {
  const selecionadas = apresentacoesEditaveis([
    { id: 1, nome: "Garrafa", unidade: "unidade", fatorBase: 1, ativo: true },
    { id: 2, nome: "Dose antiga", unidade: "dose", fatorBase: 40, ativo: false },
  ]);
  assert.deepEqual(selecionadas, [{ id: 1, nome: "Garrafa", unidade: "unidade", fatorBase: 1, ativo: true }]);
});

test("apresentação exige conversão positiva coerente com a unidade", () => {
  assert.throws(() => validarCadastroEstoque({ tipoEstoque: "unidade", conteudoEmbalagemMl: null, volumeDoseMl: null, apresentacoes: [{ nome: "Caixa", unidade: "caixa", fatorBase: 0, ativo: true }] }), /fator/i);
  assert.throws(() => validarCadastroEstoque({ tipoEstoque: "liquido", conteudoEmbalagemMl: 1000, volumeDoseMl: 50, apresentacoes: [{ nome: "Dose", unidade: "dose", fatorBase: 40, ativo: true }] }), /dose/i);
});

test("ficha recusa ingrediente repetido, produto não líquido e autorreferência", () => {
  const produtos = new Map([[1, "preparado"], [2, "liquido"], [3, "unidade"]] as const);
  assert.throws(() => validarFichaTecnica(1, [{ ingredienteId: 2, quantidadeMl: 40 }, { ingredienteId: 2, quantidadeMl: 20 }], produtos), /repetido/i);
  assert.throws(() => validarFichaTecnica(1, [{ ingredienteId: 3, quantidadeMl: 40 }], produtos), /líquido/i);
  assert.throws(() => validarFichaTecnica(1, [{ ingredienteId: 1, quantidadeMl: 40 }], produtos), /próprio/i);
  assert.deepEqual(validarFichaTecnica(1, [{ ingredienteId: 2, quantidadeMl: 50 }], produtos), [{ ingredienteId: 2, quantidadeMl: 50 }]);
});
