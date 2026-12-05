import { createHash } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { obterDbPostgres, type PostgresDb } from "../../db/postgres";
import { caixaSessao, cliente, comanda, comandaLancamento, consumo, consumoItem, consumoItemIngrediente, fichaTecnicaItem, movimentoEstoque, produto, produtoApresentacao, promocao, promocaoProduto, rateio, recebimento, recebimentoParcela, sangriaCaixa, type Consumo, type Produto, type TipoSaldoEstoque } from "../../db/schema.postgres";
import { converterApresentacao, planejarConsumoEstoque, type ConfirmacaoEstoque, type MovimentoEstoquePlanejado } from "../domain/inventory";
import { validarRateio } from "../domain/money";
import { exigirCaixaAberto } from "./cash-register-service";
import { obterSaldos, registrarMovimentos, type EstoqueTx } from "./inventory-service";
import { aplicarPromocaoCentavos, isPromocaoValida, type PromocaoAtiva } from "./promotion-service";
import { calcularSaldoDosLancamentos, obterExtratoComanda } from "./command-service";

const inteiro = z.number().int().safe();
const positivo = inteiro.positive();
const forma = z.enum(["dinheiro", "cartao", "pix"]);
const novoClienteSchema = z.object({ nome: z.string().trim().min(1).max(200), telefone: z.string().trim().max(40).nullish() });
const parteSchema = z.discriminatedUnion("destino", [
  z.object({ destino: z.literal("pagamento_imediato"), valorCentavos: positivo }),
  z.object({ destino: z.literal("comanda"), valorCentavos: positivo, comandaId: positivo.optional(), novoCliente: novoClienteSchema.optional(), referenciaNovoCliente: z.string().trim().regex(/^[A-Za-z0-9_-]{8,100}$/, "Referência opaca inválida.").optional() }),
]);
const confirmacaoSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("abrir_embalagem"), produtoId: positivo, quantidadeEmbalagens: positivo }),
  z.object({ tipo: z.literal("estoque_negativo"), produtoId: positivo, tipoSaldo: z.enum(["unidades_fechadas", "volume_aberto_ml"]), deficitBase: positivo }),
]);
const inputSchema = z.object({
  idempotencyKey: z.string().trim().min(1).max(200),
  itens: z.array(z.object({ produtoId: positivo, apresentacaoId: positivo.nullish(), quantidade: positivo, geloNovo: z.boolean().optional(), rateios: z.array(parteSchema).optional(), comandaIntegralId: positivo.optional() })).min(1).max(500),
  descontoCentavos: inteiro.nonnegative().default(0),
  descontoPercentual: z.number().finite().min(0).max(100).default(0),
  parcelas: z.array(z.object({ formaPagamento: forma, tipoCartao: z.enum(["debito", "credito"]).optional(), valorCentavos: positivo })).default([]),
  valorRecebidoDinheiroCentavos: inteiro.nonnegative().optional(),
  confirmacoes: z.array(confirmacaoSchema).default([]),
  versaoRateio: z.literal(2).optional(),
  cotacaoFingerprint: z.string().trim().min(1).max(200).optional(),
  // Usado exclusivamente pelo adaptador de payload legado: resolve o total dentro do tx.
  pagamentoLegado: z.object({ formaPagamento: forma, tipoCartao: z.enum(["debito", "credito"]).optional() }).optional(),
});
export type FinalizarConsumoInput = z.input<typeof inputSchema>;
type Pedido = z.output<typeof inputSchema>;
type Parte = z.infer<typeof parteSchema>;

export class ErroVenda extends Error {
  constructor(readonly code: string, message: string, readonly status = 400, readonly confirmacoes: ConfirmacaoEstoque[] = [], readonly cotacao?: CotacaoConsumo) { super(message); }
}

function seguro(valor: number, campo: string): number {
  if (!Number.isSafeInteger(valor) || valor < 0) throw new ErroVenda("VALOR_INVALIDO", `${campo} excede inteiros seguros não negativos.`);
  return valor;
}
function centavos(reais: number): number { return seguro(Math.round(reais * 100), "Preço"); }
function soma(valores: number[]): number { return valores.reduce((a, b) => seguro(a + b, "Total"), 0); }
function percentual(total: number, valor: number): number {
  const pontosBase = Math.round(valor * 100);
  if (Math.abs(valor * 100 - pontosBase) > 0.0000001) throw new ErroVenda("DESCONTO_INVALIDO", "Percentual aceita até duas casas decimais.");
  return Number((BigInt(total) * BigInt(pontosBase) + BigInt(5000)) / BigInt(10000));
}

function normalizar(input: FinalizarConsumoInput) {
  const pedido = inputSchema.parse(input);
  for (const parcela of pedido.parcelas) {
    if (parcela.formaPagamento === "cartao" && !parcela.tipoCartao) throw new ErroVenda("PAGAMENTO_INVALIDO", "Escolha débito ou crédito para o cartão.");
    if (parcela.formaPagamento !== "cartao" && parcela.tipoCartao) throw new ErroVenda("PAGAMENTO_INVALIDO", "Modalidade de cartão inválida para esta forma de pagamento.");
  }
  if (pedido.pagamentoLegado?.formaPagamento === "cartao" && !pedido.pagamentoLegado.tipoCartao) throw new ErroVenda("PAGAMENTO_INVALIDO", "Escolha débito ou crédito para o cartão.");
  if (pedido.pagamentoLegado?.formaPagamento !== "cartao" && pedido.pagamentoLegado?.tipoCartao) throw new ErroVenda("PAGAMENTO_INVALIDO", "Modalidade de cartão inválida para esta forma de pagamento.");
  if (pedido.descontoCentavos > 0 && pedido.descontoPercentual > 0) throw new ErroVenda("DESCONTO_INVALIDO", "Informe apenas um tipo de desconto.");
  percentual(0, pedido.descontoPercentual);
  if (pedido.pagamentoLegado && (pedido.parcelas.length || pedido.itens.some((i) => i.rateios !== undefined || i.comandaIntegralId !== undefined))) throw new ErroVenda("RATEIO_INVALIDO", "Pagamento legado não aceita rateio ou parcelas explícitas.");
  if (pedido.versaoRateio === 2 && !pedido.cotacaoFingerprint) throw new ErroVenda("COTACAO_OBRIGATORIA", "Cotação autoritativa é obrigatória para o novo rateio.");
  for (const item of pedido.itens) {
    if (!pedido.pagamentoLegado && (item.rateios === undefined) === (item.comandaIntegralId === undefined)) throw new ErroVenda("RATEIO_INVALIDO", "Informe rateios ou uma comanda integral para cada item.");
    for (const parte of item.rateios ?? []) {
      if (parte.destino === "comanda" && Boolean(parte.comandaId) === Boolean(parte.novoCliente)) throw new ErroVenda("RATEIO_INVALIDO", "Informe comanda existente ou novo cliente para cada parte.");
      if (pedido.versaoRateio === 2 && parte.destino === "comanda" && parte.novoCliente && !parte.referenciaNovoCliente) throw new ErroVenda("RATEIO_INVALIDO", "Referência do novo cliente é obrigatória.");
    }
  }
  // A ordem dos itens é material: determina o último item que recebe o resto do desconto.
  // Confirmações autorizam o plano atual e não alteram a identidade financeira do pedido.
  const canonico = {
    itens: pedido.itens.map((i) => ({ produtoId: i.produtoId, apresentacaoId: i.apresentacaoId ?? null, quantidade: i.quantidade, geloNovo: i.geloNovo ?? null, ...(i.comandaIntegralId ? { comandaIntegralId: i.comandaIntegralId } : {}), rateios: i.rateios?.map((p) => p.destino === "pagamento_imediato" ? { destino: p.destino, valorCentavos: p.valorCentavos } : { destino: p.destino, valorCentavos: p.valorCentavos, comandaId: p.comandaId ?? null, novoCliente: p.novoCliente ? { nome: p.novoCliente.nome, telefone: p.novoCliente.telefone || null } : null, referenciaNovoCliente: p.referenciaNovoCliente ?? null }) ?? null })),
    descontoCentavos: pedido.descontoCentavos, descontoPercentual: pedido.descontoPercentual,
    parcelas: pedido.parcelas, valorRecebidoDinheiroCentavos: pedido.valorRecebidoDinheiroCentavos ?? null, versaoRateio: pedido.versaoRateio ?? null, cotacaoFingerprint: pedido.cotacaoFingerprint ?? null,
    pagamentoLegado: pedido.pagamentoLegado ?? null,
  };
  return { pedido, requestFingerprint: createHash("sha256").update(JSON.stringify(canonico)).digest("hex") };
}

const legadoSchema = z.object({
  itens: z.array(z.object({ produtoId: positivo, quantidade: positivo, geloNovo: z.boolean().optional() }).strict()).min(1),
  formaPagamento: forma,
  tipoCartao: z.enum(["debito", "credito"]).optional(),
  valorRecebido: z.number().finite().nonnegative().optional(),
  descontoValor: z.number().finite().nonnegative().optional(),
  descontoPercentual: z.number().finite().min(0).max(100).optional(),
  confirmacoes: z.array(confirmacaoSchema).optional(),
});
export function adaptarVendaLegada(body: unknown, idempotencyKey: string): FinalizarConsumoInput {
  if (body && typeof body === "object" && ("parcelas" in body || "pagamentoLegado" in body)) throw new ErroVenda("RATEIO_INVALIDO", "Payload legado não aceita parcelas ou pagamentoLegado explícitos.");
  const dados = legadoSchema.parse(body);
  return { idempotencyKey, itens: dados.itens, pagamentoLegado: { formaPagamento: dados.formaPagamento, tipoCartao: dados.tipoCartao }, descontoCentavos: centavos(dados.descontoValor ?? 0), descontoPercentual: dados.descontoPercentual, valorRecebidoDinheiroCentavos: dados.formaPagamento === "dinheiro" && dados.valorRecebido !== undefined ? centavos(dados.valorRecebido) : undefined, confirmacoes: dados.confirmacoes };
}

async function promocoesAtuais(tx: EstoqueTx): Promise<PromocaoAtiva[]> {
  const promos = await tx.select().from(promocao).where(eq(promocao.ativo, true));
  const vinculos = await tx.select().from(promocaoProduto);
  return promos.map((p) => ({ ...p, produtoIds: vinculos.filter((v) => v.promocaoId === p.id).map((v) => v.produtoId) }));
}

type Demanda = { produto: Produto; tipoSaldo: TipoSaldoEstoque; quantidade: number; tipoMovimento: "venda" | "consumo_ficha" };
async function planejarEstoque(demandas: Demanda[], confirmadas: Pedido["confirmacoes"], tx: EstoqueTx) {
  const saldos = await obterSaldos(demandas.map((d) => d.produto.id), tx);
  const movimentos: MovimentoEstoquePlanejado[] = [];
  const exigidas: ConfirmacaoEstoque[] = [];
  // Reservar unidades vendidas antes de considerar garrafas disponíveis para abertura.
  for (const tipoSaldo of ["unidades_fechadas", "volume_aberto_ml"] as const) {
    const grupos = new Map<number, Demanda[]>();
    for (const d of demandas.filter((d) => d.tipoSaldo === tipoSaldo)) grupos.set(d.produto.id, [...(grupos.get(d.produto.id) ?? []), d]);
    for (const [produtoId, grupo] of grupos) {
      const p = grupo[0].produto;
      const saldo = saldos[produtoId];
      const total = soma(grupo.map((g) => g.quantidade));
      const plano = tipoSaldo === "unidades_fechadas"
        ? planejarConsumoEstoque({ produtoId, modo: "unidades", unidadesFechadas: saldo.unidadesFechadas, consumoUnidades: total, permitirNegativo: false, tipoMovimentoConsumo: "venda" })
        : planejarConsumoEstoque({ produtoId, modo: "volume", ...saldo, consumoMl: total, embalagemMl: p.conteudoEmbalagemMl ?? 0, confirmarAbertura: false, permitirNegativo: false, tipoMovimentoConsumo: "venda" });
      exigidas.push(...plano.confirmacoes);
      movimentos.push(...plano.movimentos.filter((m) => m.tipoMovimento === "abertura_embalagem"));
      for (const tipoMovimento of ["venda", "consumo_ficha"] as const) {
        const quantidade = soma(grupo.filter((d) => d.tipoMovimento === tipoMovimento).map((d) => d.quantidade));
        if (quantidade) movimentos.push({ produtoId, tipoSaldo, quantidadeBase: -quantidade, tipoMovimento });
      }
      saldos[produtoId] = tipoSaldo === "unidades_fechadas" ? { ...saldo, unidadesFechadas: plano.saldoFinal.unidadesFechadas } : plano.saldoFinal;
    }
  }
  const pendentes = exigidas.filter((e) => !confirmadas.some((c) => JSON.stringify(c) === JSON.stringify(e)));
  // Devolver o conjunto completo permite substituir a lista no próximo envio,
  // inclusive quando uma confirmação antiga deixou de coincidir com o saldo atual.
  if (pendentes.length) throw new ErroVenda(pendentes.some((c) => c.tipo === "abrir_embalagem") ? "ABERTURA_EMBALAGEM_NECESSARIA" : "ESTOQUE_NEGATIVO_CONFIRMAR", "Confirme as operações de estoque para concluir a venda.", 409, exigidas);
  return movimentos;
}

function distribuirDesconto(subtotais: number[], desconto: number): number[] {
  const total = soma(subtotais);
  if (desconto > total) throw new ErroVenda("DESCONTO_INVALIDO", "Desconto maior que o total após promoções.");
  if (!desconto) return subtotais;
  const descontos = subtotais.map((valor) => Number(BigInt(valor) * BigInt(desconto) / BigInt(total)));
  let restante = desconto - soma(descontos);
  // Normalmente todo o resto cabe no último item; em itens de 1 centavo, respeitar
  // seu limite e distribuir o excedente de trás para frente evita subtotal negativo.
  for (let i = descontos.length - 1; i >= 0 && restante; i--) {
    const adicional = Math.min(restante, subtotais[i] - descontos[i]);
    descontos[i] += adicional;
    restante -= adicional;
  }
  return subtotais.map((valor, i) => valor - descontos[i]);
}

async function resolverCotacaoInterna(pedido: Pedido, tx: EstoqueTx, agora: Date) {
  const promos = await promocoesAtuais(tx);
  const demandas: Demanda[] = [];
  const itens = [] as Array<{ input: Pedido["itens"][number]; produto: Produto; apresentacaoId: number | null; apresentacaoNome: string | null; preco: number; precoCobranca: number; bruto: number; promocional: number; ingredientes: { ingredienteId: number; nomeIngrediente: string; quantidadeMl: number | null; quantidadeUnidades: number | null }[] }>;
  for (const item of pedido.itens) {
    const [p] = await tx.select().from(produto).where(eq(produto.id, item.produtoId)).limit(1);
    if (!p?.ativo) throw new ErroVenda("PRODUTO_INVALIDO", `Produto ${item.produtoId} não encontrado ou inativo.`);
    const [a] = item.apresentacaoId ? await tx.select().from(produtoApresentacao).where(and(eq(produtoApresentacao.id, item.apresentacaoId), eq(produtoApresentacao.produtoId, p.id))).limit(1) : [];
    if (item.apresentacaoId && !a?.ativo) throw new ErroVenda("APRESENTACAO_INVALIDA", "Apresentação ativa não encontrada para o produto.");
    const quantidadeBase = a ? converterApresentacao(a, item.quantidade) : item.quantidade;
    const preco = a?.precoCentavos ?? centavos(p.preco);
    if (!Number.isSafeInteger(preco) || preco <= 0) throw new ErroVenda("PRECO_INVALIDO", "Preço deve ser positivo em centavos seguros.");
    const precoPromocional = promos.filter((promo) => promo.produtoIds.includes(p.id) && isPromocaoValida(promo, agora)).reduce((menor, promo) => Math.min(menor, aplicarPromocaoCentavos(preco, promo).precoFinalCentavos), preco);
    if (item.geloNovo !== undefined && p.categoria !== "copao") throw new ErroVenda("GELO_NOVO_INVALIDO", "A opção de gelo é exclusiva para copões.");
    if (p.categoria === "copao" && item.geloNovo === undefined) throw new ErroVenda("GELO_NOVO_OBRIGATORIO", "Informe se o gelo do copão é novo.");
    // Promoções não acumulam com o desconto de gelo. Sem promoção, gelo não novo reduz R$ 2,00.
    const precoCobranca = item.geloNovo === false && precoPromocional === preco ? Math.max(0, preco - 200) : precoPromocional;
    const ingredientes: { ingredienteId: number; nomeIngrediente: string; quantidadeMl: number | null; quantidadeUnidades: number | null }[] = [];
    if (p.tipoEstoque === "unidade" || p.tipoEstoque === "liquido") {
      const tipoSaldo = a?.tipoSaldo ?? "unidades_fechadas";
      if (p.tipoEstoque === "unidade" && tipoSaldo !== "unidades_fechadas") throw new ErroVenda("APRESENTACAO_INVALIDA", "Produto por unidade exige unidades fechadas.");
      demandas.push({ produto: p, tipoSaldo, quantidade: quantidadeBase, tipoMovimento: "venda" });
    } else if (p.tipoEstoque === "preparado") {
      if (a && a.tipoSaldo !== "unidades_fechadas") throw new ErroVenda("APRESENTACAO_INVALIDA", "Preparado exige apresentação em unidades.");
      const ficha = await tx.select().from(fichaTecnicaItem).where(eq(fichaTecnicaItem.produtoPreparadoId, p.id)).orderBy(asc(fichaTecnicaItem.id));
      if (!ficha.length) throw new ErroVenda("FICHA_INVALIDA", "Produto preparado exige ficha técnica.");
      for (const componente of ficha) {
        const [ingrediente] = await tx.select().from(produto).where(eq(produto.id, componente.ingredienteId)).limit(1);
        if (!ingrediente?.ativo || (ingrediente.tipoEstoque !== "liquido" && ingrediente.tipoEstoque !== "unidade") || ingrediente.id === p.id) throw new ErroVenda("FICHA_INVALIDA", "Ingrediente ativo da receita não encontrado.");
        if (ingrediente.tipoEstoque === "liquido" && componente.quantidadeMl) {
          const quantidadeMl = seguro(componente.quantidadeMl * quantidadeBase, "Volume de ingrediente");
          ingredientes.push({ ingredienteId: ingrediente.id, nomeIngrediente: ingrediente.nome, quantidadeMl, quantidadeUnidades: null });
          demandas.push({ produto: ingrediente, tipoSaldo: "volume_aberto_ml", quantidade: quantidadeMl, tipoMovimento: "consumo_ficha" });
        } else if (ingrediente.tipoEstoque === "unidade" && componente.quantidadeUnidades) {
          const quantidadeUnidades = seguro(componente.quantidadeUnidades * quantidadeBase, "Quantidade de ingrediente");
          ingredientes.push({ ingredienteId: ingrediente.id, nomeIngrediente: ingrediente.nome, quantidadeMl: null, quantidadeUnidades });
          demandas.push({ produto: ingrediente, tipoSaldo: "unidades_fechadas", quantidade: quantidadeUnidades, tipoMovimento: "consumo_ficha" });
        } else throw new ErroVenda("FICHA_INVALIDA", "A unidade de medida do ingrediente não corresponde ao seu controle de estoque.");
      }
    }
    itens.push({ input: item, produto: p, apresentacaoId: a?.id ?? null, apresentacaoNome: a?.nome ?? null, preco, precoCobranca, bruto: seguro(preco * item.quantidade, "Subtotal bruto"), promocional: seguro(precoCobranca * item.quantidade, "Subtotal promocional"), ingredientes });
  }
  const bruto = soma(itens.map((i) => i.bruto));
  const aposPromocoes = soma(itens.map((i) => i.promocional));
  const descontoManual = pedido.descontoPercentual ? percentual(aposPromocoes, pedido.descontoPercentual) : pedido.descontoCentavos;
  const finais = distribuirDesconto(itens.map((i) => i.promocional), descontoManual);
  const totalFinalCentavos = soma(finais);
  const base = { itens: itens.map((item, indice) => ({ produtoId: item.produto.id, apresentacaoId: item.apresentacaoId, nomeProduto: item.produto.nome, apresentacaoNome: item.apresentacaoNome, quantidade: item.input.quantidade, geloNovo: item.input.geloNovo ?? null, precoUnitarioCentavos: item.precoCobranca, subtotalCentavos: finais[indice] })), totalBrutoCentavos: bruto, descontoCentavos: bruto - totalFinalCentavos, totalFinalCentavos };
  return { ...base, fingerprint: createHash("sha256").update(JSON.stringify(base)).digest("hex"), itensResolvidos: itens, finais, demandas };
}

type CotacaoInterna = Awaited<ReturnType<typeof resolverCotacaoInterna>>;
export type CotacaoConsumo = Omit<CotacaoInterna, "itensResolvidos" | "finais" | "demandas">;
export async function cotarConsumo(input: { itens: { produtoId: number; apresentacaoId?: number | null; quantidade: number; geloNovo?: boolean }[]; descontoCentavos?: number; descontoPercentual?: number }, conexao: PostgresDb = obterDbPostgres(), agora = new Date()): Promise<CotacaoConsumo> {
  const { pedido } = normalizar({ idempotencyKey: "cotacao", itens: input.itens.map((item) => ({ ...item, rateios: [] })), parcelas: [], descontoCentavos: input.descontoCentavos, descontoPercentual: input.descontoPercentual });
  return conexao.transaction(async (tx) => { const { itensResolvidos: _i, finais: _f, demandas: _d, ...cotacao } = await resolverCotacaoInterna(pedido, tx, agora); return cotacao; });
}

async function carregarResultado(registro: Consumo, tx: EstoqueTx, pedido: Pedido) {
  const linhas = await tx.select().from(consumoItem).where(eq(consumoItem.consumoId, registro.id)).orderBy(asc(consumoItem.id));
  type ItemComResultado = typeof consumoItem.$inferSelect & { vendaId: number; precoUnitario: number; subtotal: number; ingredientes: Array<typeof consumoItemIngrediente.$inferSelect>; rateios: Array<typeof rateio.$inferSelect & { destinoLabel: string; saldoRestanteCentavos: number | null }> };
  const itens: ItemComResultado[] = [];
  for (const i of linhas) {
    const ingredientes = await tx.select().from(consumoItemIngrediente).where(eq(consumoItemIngrediente.consumoItemId, i.id)).orderBy(asc(consumoItemIngrediente.id));
    const partes = await tx.select().from(rateio).where(eq(rateio.consumoItemId, i.id)).orderBy(asc(rateio.id));
    const rateios: ItemComResultado["rateios"] = [];
    for (const parte of partes) {
      if (parte.destino === "pagamento_imediato" || !parte.comandaId) rateios.push({ ...parte, destinoLabel: "Pagamento imediato", saldoRestanteCentavos: null });
      else {
        const extrato = await obterExtratoComanda(parte.comandaId, tx);
        rateios.push({ ...parte, destinoLabel: extrato.cliente?.nome || extrato.comanda.identificador, saldoRestanteCentavos: extrato.saldoCentavos });
      }
    }
    itens.push({ ...i, vendaId: registro.id, precoUnitario: i.precoUnitarioCentavos / 100, subtotal: i.subtotalCentavos / 100, ingredientes, rateios });
  }
  const [recibo] = await tx.select().from(recebimento).where(eq(recebimento.consumoId, registro.id)).limit(1);
  const parcelas = recibo ? await tx.select().from(recebimentoParcela).where(eq(recebimentoParcela.recebimentoId, recibo.id)).orderBy(asc(recebimentoParcela.id)) : [];
  const dinheiroGratuitoLegado = registro.totalFinalCentavos === 0 && pedido.pagamentoLegado?.formaPagamento === "dinheiro" ? pedido.valorRecebidoDinheiroCentavos ?? null : null;
  const destinosMap = new Map<string, { tipo: "imediato" | "comanda"; label: string; valorCentavos: number; saldoRestanteCentavos: number | null }>();
  for (const parte of itens.flatMap((item) => item.rateios)) {
    const chave = parte.destino === "pagamento_imediato" ? "imediato" : `comanda:${parte.comandaId}`;
    const anterior = destinosMap.get(chave);
    destinosMap.set(chave, { tipo: parte.destino === "pagamento_imediato" ? "imediato" : "comanda", label: parte.destinoLabel, valorCentavos: (anterior?.valorCentavos ?? 0) + parte.valorCentavos, saldoRestanteCentavos: parte.saldoRestanteCentavos });
  }
  const { resultadoFinalSnapshotJson: _snapshotInterno, ...registroPublico } = registro;
  return {
    ...registroPublico, consumoId: registro.id, total: registro.totalBrutoCentavos / 100, totalFinal: registro.totalFinalCentavos / 100,
    descontoValor: registro.descontoCentavos ? registro.descontoCentavos / 100 : null, descontoPercentual: null,
    formaPagamento: parcelas.length === 1 ? parcelas[0].formaPagamento : parcelas.length ? "misto" as const : pedido.pagamentoLegado?.formaPagamento ?? null,
    valorRecebido: recibo?.valorRecebidoDinheiroCentavos == null ? (dinheiroGratuitoLegado === null ? null : dinheiroGratuitoLegado / 100) : recibo.valorRecebidoDinheiroCentavos / 100,
    troco: recibo?.trocoCentavos == null ? (dinheiroGratuitoLegado === null ? null : dinheiroGratuitoLegado / 100) : recibo.trocoCentavos / 100,
    itens, recebimento: recibo ?? null, parcelas, destinos: [...destinosMap.values()],
    movimentosFisicos: await tx.select().from(movimentoEstoque).where(and(eq(movimentoEstoque.origemTipo, "consumo"), eq(movimentoEstoque.origemId, registro.id))).orderBy(asc(movimentoEstoque.id)),
  };
}
export type FinalizarConsumoResult = Awaited<ReturnType<typeof carregarResultado>>;

const resultadoSnapshotSchema = z.object({
  id: positivo,
  consumoId: positivo,
  itens: z.array(z.object({}).passthrough()),
  parcelas: z.array(z.object({}).passthrough()),
  destinos: z.array(z.object({}).passthrough()),
  movimentosFisicos: z.array(z.object({}).passthrough()),
}).passthrough();

function lerResultadoSnapshot(registro: Consumo): FinalizarConsumoResult | null {
  if (registro.resultadoFinalSnapshotJson === null) return null;
  try {
    const validado = resultadoSnapshotSchema.parse(JSON.parse(registro.resultadoFinalSnapshotJson));
    if (validado.id !== registro.id || validado.consumoId !== registro.id) throw new Error("Snapshot pertence a outro consumo.");
    return validado as unknown as FinalizarConsumoResult;
  } catch {
    throw new ErroVenda("SNAPSHOT_RESULTADO_INVALIDO", "O resultado imutável desta venda está inválido.", 500);
  }
}

async function congelarResultado(registro: Consumo, resultado: FinalizarConsumoResult, tx: EstoqueTx): Promise<FinalizarConsumoResult> {
  let json: string;
  try { json = JSON.stringify(resultado); }
  catch { throw new ErroVenda("SNAPSHOT_RESULTADO_INVALIDO", "Não foi possível congelar o resultado final da venda.", 500); }
  const [atualizado] = await tx.update(consumo).set({ resultadoFinalSnapshotJson: json }).where(eq(consumo.id, registro.id)).returning();
  if (!atualizado?.resultadoFinalSnapshotJson) throw new ErroVenda("SNAPSHOT_RESULTADO_INVALIDO", "O resultado final da venda não foi persistido.", 500);
  return lerResultadoSnapshot(atualizado)!;
}

export async function finalizarConsumo(input: FinalizarConsumoInput, conexao: PostgresDb = obterDbPostgres(), agora = new Date()): Promise<FinalizarConsumoResult> {
  const { pedido, requestFingerprint } = normalizar(input);
  return conexao.transaction(async (tx) => {
    const [existente] = await tx.select().from(consumo).where(eq(consumo.idempotencyKey, pedido.idempotencyKey)).limit(1);
    if (existente) {
      if (existente.requestFingerprint !== requestFingerprint) throw new ErroVenda("IDEMPOTENCY_CONFLICT", "Esta chave já foi usada com outros dados de consumo.", 409);
      return lerResultadoSnapshot(existente) ?? await carregarResultado(existente, tx, pedido);
    }
    const caixa = await exigirCaixaAberto(tx, agora);
    const cotacao = await resolverCotacaoInterna(pedido, tx, agora);
    const { itensResolvidos: itens, finais, demandas, totalBrutoCentavos: bruto, totalFinalCentavos: totalFinal } = cotacao;
    if (pedido.cotacaoFingerprint && pedido.cotacaoFingerprint !== cotacao.fingerprint) throw new ErroVenda("COTACAO_ALTERADA", "Preços ou promoções mudaram. Revise a divisão antes de concluir.", 409, [], (({ itensResolvidos: _i, finais: _f, demandas: _d, ...publica }) => publica)(cotacao));
    const partes = itens.map((i, indice): Parte[] => pedido.pagamentoLegado
      ? (finais[indice] ? [{ destino: "pagamento_imediato", valorCentavos: finais[indice] }] : [])
      : i.input.comandaIntegralId
        ? (finais[indice] ? [{ destino: "comanda", comandaId: i.input.comandaIntegralId, valorCentavos: finais[indice] }] : [])
        : i.input.rateios!);
    partes.forEach((lista, i) => {
      if (finais[i] === 0 && lista.length === 0) return;
      try { validarRateio(finais[i], lista.map((p) => p.valorCentavos)); }
      catch (error) { throw new ErroVenda("RATEIO_INVALIDO", (error as Error).message); }
    });
    const imediato = soma(partes.flat().filter((p) => p.destino === "pagamento_imediato").map((p) => p.valorCentavos));
    const parcelas = pedido.pagamentoLegado ? (imediato ? [{ formaPagamento: pedido.pagamentoLegado.formaPagamento, tipoCartao: pedido.pagamentoLegado.tipoCartao, valorCentavos: imediato }] : []) : pedido.parcelas;
    if (soma(parcelas.map((p) => p.valorCentavos)) !== imediato) throw new ErroVenda("PAGAMENTO_INVALIDO", "Parcelas devem somar somente o pagamento imediato.");
    const dinheiro = soma(parcelas.filter((p) => p.formaPagamento === "dinheiro").map((p) => p.valorCentavos));
    if (dinheiro && (pedido.valorRecebidoDinheiroCentavos === undefined || pedido.valorRecebidoDinheiroCentavos < dinheiro)) throw new ErroVenda("PAGAMENTO_INVALIDO", "Valor recebido em dinheiro insuficiente.");
    const dinheiroGratuitoLegado = totalFinal === 0 && pedido.pagamentoLegado?.formaPagamento === "dinheiro";
    if (!dinheiro && pedido.valorRecebidoDinheiroCentavos !== undefined && !dinheiroGratuitoLegado) throw new ErroVenda("PAGAMENTO_INVALIDO", "Valor recebido em dinheiro exige parcela em dinheiro.");
    const movimentos = await planejarEstoque(demandas, pedido.confirmacoes, tx);
    const [registro] = await tx.insert(consumo).values({ caixaId: caixa.id, idempotencyKey: pedido.idempotencyKey, requestFingerprint, totalBrutoCentavos: bruto, descontoCentavos: bruto - totalFinal, totalFinalCentavos: totalFinal, createdAt: agora }).returning();
    const novasComandas = new Map<string, number>();
    for (const [indice, item] of itens.entries()) {
      const [itemSalvo] = await tx.insert(consumoItem).values({ consumoId: registro.id, produtoId: item.produto.id, apresentacaoId: item.apresentacaoId, nomeProduto: item.produto.nome, quantidade: item.input.quantidade, precoUnitarioCentavos: item.precoCobranca, subtotalCentavos: finais[indice], geloNovo: item.input.geloNovo ?? null, createdAt: agora }).returning();
      if (item.ingredientes.length) await tx.insert(consumoItemIngrediente).values(item.ingredientes.map((i) => ({ ...i, consumoItemId: itemSalvo.id, createdAt: agora })));
      for (const [indiceParte, parte] of partes[indice].entries()) {
        let comandaId: number | null = null;
        let comandaLancamentoId: number | null = null;
        if (parte.destino === "comanda") {
          comandaId = parte.comandaId ?? null;
          if (parte.novoCliente) {
            const chaveCliente = parte.referenciaNovoCliente ?? `legado:${indice}:${indiceParte}`;
            comandaId = novasComandas.get(chaveCliente) ?? null;
            if (!comandaId) {
              const [pessoa] = await tx.insert(cliente).values({ nome: parte.novoCliente.nome, telefone: parte.novoCliente.telefone || null, createdAt: agora, updatedAt: agora }).returning();
              const [conta] = await tx.insert(comanda).values({ clienteId: pessoa.id, identificador: pessoa.nome, createdAt: agora }).returning();
              comandaId = conta.id;
              novasComandas.set(chaveCliente, conta.id);
            }
          }
          const [conta] = await tx.select().from(comanda).where(eq(comanda.id, comandaId!)).limit(1);
          if (!conta || conta.status !== "aberta") throw new ErroVenda("COMANDA_INVALIDA", "Comanda aberta não encontrada.");
          const [clienteAtivo] = conta.clienteId ? await tx.select().from(cliente).where(and(eq(cliente.id, conta.clienteId), eq(cliente.ativo, true))).limit(1) : [];
          if (conta.clienteId && !clienteAtivo) throw new ErroVenda("CLIENTE_INVALIDO", "Cliente da comanda está inativo.");
          const [lancamento] = await tx.insert(comandaLancamento).values({ comandaId: conta.id, tipo: "debito", valorCentavos: parte.valorCentavos, descricao: item.produto.nome, origemTipo: "consumo", origemId: registro.id, createdAt: agora }).returning();
          comandaLancamentoId = lancamento.id;
          const saldoCentavos = await calcularSaldoDosLancamentos(conta.id, tx);
          await tx.update(comanda).set({ total: saldoCentavos / 100 }).where(eq(comanda.id, conta.id));
        }
        await tx.insert(rateio).values({ consumoItemId: itemSalvo.id, destino: parte.destino, valorCentavos: parte.valorCentavos, comandaId, comandaLancamentoId, createdAt: agora });
      }
    }
    await registrarMovimentos(movimentos.map((m) => ({ ...m, origemTipo: "consumo", origemId: registro.id })), tx);
    if (imediato) {
      const [recibo] = await tx.insert(recebimento).values({ caixaId: caixa.id, consumoId: registro.id, idempotencyKey: `consumo:${pedido.idempotencyKey}`, totalCentavos: imediato, valorRecebidoDinheiroCentavos: dinheiro ? pedido.valorRecebidoDinheiroCentavos : null, trocoCentavos: dinheiro ? pedido.valorRecebidoDinheiroCentavos! - dinheiro : null, status: "confirmado", createdAt: agora }).returning();
      await tx.insert(recebimentoParcela).values(parcelas.map((p) => ({ ...p, recebimentoId: recibo.id })));
    }
    return congelarResultado(registro, await carregarResultado(registro, tx, pedido), tx);
  });
}

export async function cancelarConsumo(consumoId: number, conexao: PostgresDb = obterDbPostgres(), agora = new Date()) {
  if (!Number.isSafeInteger(consumoId) || consumoId <= 0) throw new ErroVenda("VALIDACAO", "Venda inválida.");
  return conexao.transaction(async (tx) => {
    const [registro] = await tx.select().from(consumo).where(eq(consumo.id, consumoId)).limit(1);
    if (!registro) throw new ErroVenda("VENDA_NAO_ENCONTRADA", "Venda não encontrada.", 404);
    if (registro.status === "estornado") return registro;
    const [caixaOriginal] = await tx.select().from(caixaSessao).where(eq(caixaSessao.id, registro.caixaId)).limit(1);
    if (!caixaOriginal || caixaOriginal.status === "cancelado") throw new ErroVenda("CAIXA_INVALIDO", "O caixa original desta venda não está disponível.", 409);

    const rateiosDaVenda = (await tx.select({ parte: rateio }).from(rateio)
      .innerJoin(consumoItem, eq(consumoItem.id, rateio.consumoItemId))
      .where(eq(consumoItem.consumoId, consumoId))).map(({ parte }) => parte);
    const debitosComanda = await tx.select().from(comandaLancamento).where(and(eq(comandaLancamento.origemTipo, "consumo"), eq(comandaLancamento.origemId, consumoId)));
    const comandasAfetadas = [...new Set(rateiosDaVenda.flatMap((parte) => parte.comandaId == null ? [] : [parte.comandaId]))];
    for (const comandaId of comandasAfetadas) {
      const [recebimentoAtivo] = await tx.select({ id: recebimento.id }).from(recebimento).where(and(eq(recebimento.comandaId, comandaId), eq(recebimento.status, "confirmado"))).limit(1);
      if (recebimentoAtivo) throw new ErroVenda("RECEBIMENTO_COMANDA_ATIVO", "Estorne os recebimentos da comanda antes de cancelar esta venda.", 409);
    }
    for (const debito of debitosComanda) {
      const [estornoExistente] = await tx.select({ id: comandaLancamento.id }).from(comandaLancamento).where(eq(comandaLancamento.estornaLancamentoId, debito.id)).limit(1);
      if (estornoExistente) throw new ErroVenda("INTEGRIDADE", "Esta venda já possui um estorno de cobrança.", 409);
      await tx.insert(comandaLancamento).values({ comandaId: debito.comandaId, tipo: "credito", valorCentavos: debito.valorCentavos, descricao: `Estorno: ${debito.descricao}`, origemTipo: "estorno_consumo", origemId: consumoId, estornaLancamentoId: debito.id, createdAt: agora });
    }
    for (const comandaId of comandasAfetadas) {
      const extrato = await obterExtratoComanda(comandaId, tx);
      await tx.update(comanda).set({ total: extrato.saldoCentavos / 100 }).where(eq(comanda.id, comandaId));
    }

    const movimentos = await tx.select().from(movimentoEstoque).where(and(eq(movimentoEstoque.origemTipo, "consumo"), eq(movimentoEstoque.origemId, consumoId)));
    for (const movimento of movimentos) {
      const [estornoExistente] = await tx.select({ id: movimentoEstoque.id }).from(movimentoEstoque).where(eq(movimentoEstoque.movimentoEstornadoId, movimento.id)).limit(1);
      if (estornoExistente) throw new ErroVenda("INTEGRIDADE", "Esta venda já possui um estorno de estoque.", 409);
      await tx.insert(movimentoEstoque).values({
        produtoId: movimento.produtoId,
        tipoSaldo: movimento.tipoSaldo,
        quantidadeBase: -movimento.quantidadeBase,
        tipoMovimento: "estorno",
        origemTipo: "consumo_estorno",
        origemId: consumoId,
        movimentoEstornadoId: movimento.id,
        observacao: `Estorno da venda ${consumoId}`,
        createdAt: agora,
      });
    }
    await tx.update(recebimento).set({ status: "estornado", estornadoAt: agora }).where(and(eq(recebimento.consumoId, consumoId), eq(recebimento.status, "confirmado")));
    const [estornada] = await tx.update(consumo).set({ status: "estornado", estornadoAt: agora }).where(and(eq(consumo.id, consumoId), eq(consumo.status, "concluido"))).returning();
    if (!estornada) throw new ErroVenda("CONFLITO", "A venda foi alterada por outra operação. Atualize a página.", 409);
    if (caixaOriginal.status === "fechado") {
      const parcelasAtivas = await tx.select({ formaPagamento: recebimentoParcela.formaPagamento, valorCentavos: recebimentoParcela.valorCentavos })
        .from(recebimentoParcela).innerJoin(recebimento, eq(recebimento.id, recebimentoParcela.recebimentoId))
        .where(and(eq(recebimento.caixaId, caixaOriginal.id), eq(recebimento.status, "confirmado")));
      const totalDinheiroCentavos = soma(parcelasAtivas.filter((parcela) => parcela.formaPagamento === "dinheiro").map((parcela) => parcela.valorCentavos));
      const totalPixCentavos = soma(parcelasAtivas.filter((parcela) => parcela.formaPagamento === "pix").map((parcela) => parcela.valorCentavos));
      const totalCartaoCentavos = soma(parcelasAtivas.filter((parcela) => parcela.formaPagamento === "cartao").map((parcela) => parcela.valorCentavos));
      const sangrias = await tx.select({ valorCentavos: sangriaCaixa.valorCentavos }).from(sangriaCaixa).where(eq(sangriaCaixa.caixaId, caixaOriginal.id));
      const totalSangriasCentavos = soma(sangrias.map((sangria) => sangria.valorCentavos));
      const valorEsperadoDinheiroCentavos = caixaOriginal.fundoInicialCentavos + totalDinheiroCentavos - totalSangriasCentavos;
      const valorContadoCentavos = caixaOriginal.valorContadoCentavos;
      await tx.update(caixaSessao).set({
        totalDinheiroCentavos,
        totalPixCentavos,
        totalCartaoCentavos,
        valorEsperadoDinheiroCentavos,
        diferencaCentavos: valorContadoCentavos == null ? null : valorContadoCentavos - valorEsperadoDinheiroCentavos,
      }).where(eq(caixaSessao.id, caixaOriginal.id));
    }
    return estornada;
  });
}
