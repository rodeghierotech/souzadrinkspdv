import { and, asc, eq, inArray } from "drizzle-orm";
import { obterDbPostgres, type PostgresDb, type PostgresTransaction } from "../../db/postgres";
import {
  caixaSessao, cliente, comanda, comandaItem, comandaLancamento, consumo, consumoItem,
  movimentoEstoque, produto, rateio, recebimento, recebimentoParcela, type FormaPagamento, type TipoCartao,
} from "../../db/schema.postgres";
import { exigirCaixaAberto } from "./cash-register-service";

type CommandTx = PostgresTransaction;
type Conexao = PostgresDb | CommandTx;
type ParcelaInput = { formaPagamento: FormaPagamento; tipoCartao?: TipoCartao; valorCentavos: number };

export class ErroComanda extends Error {
  constructor(readonly code: string, message: string, readonly status = 400) { super(message); }
}

function cx(conexao: Conexao): Conexao { return conexao; }
function idSeguro(valor: number, campo = "ID") {
  if (!Number.isSafeInteger(valor) || valor <= 0) throw new ErroComanda("VALIDACAO", `${campo} inválido.`);
}
function centavosPositivos(valor: number, campo = "Valor") {
  if (!Number.isSafeInteger(valor) || valor <= 0) throw new ErroComanda("VALIDACAO", `${campo} deve ser inteiro positivo em centavos.`);
}
function centavosNaoNegativos(valor: number, campo = "Valor") {
  if (!Number.isSafeInteger(valor) || valor < 0) throw new ErroComanda("VALIDACAO", `${campo} deve ser um inteiro não negativo em centavos.`);
}
function somarSeguro(atual: number, parcela: number) {
  const total = atual + parcela;
  if (!Number.isSafeInteger(total)) throw new ErroComanda("VALOR_INVALIDO", "O total excede o limite de inteiro seguro.");
  return total;
}
function normalizarNome(nome: string) {
  return nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
}

export async function buscarClientes(termo: string, conexao: Conexao = obterDbPostgres()) {
  const busca = normalizarNome(termo);
  if (!busca) return [];
  return (await cx(conexao).select().from(cliente).where(eq(cliente.ativo, true)).orderBy(asc(cliente.nome)))
    .filter((pessoa) => normalizarNome(pessoa.nome).includes(busca));
}

export async function criarClienteEComanda(input: { nome: string; telefone?: string | null; observacao?: string | null }, conexao: PostgresDb = obterDbPostgres(), agora = new Date()) {
  const nome = input.nome?.trim();
  if (!nome) throw new ErroComanda("VALIDACAO", "Nome do cliente é obrigatório.");
  return conexao.transaction(async (tx) => {
    const [pessoa] = await tx.insert(cliente).values({ nome, telefone: input.telefone?.trim() || null, createdAt: agora, updatedAt: agora }).returning();
    const [conta] = await tx.insert(comanda).values({ clienteId: pessoa.id, identificador: nome, observacao: input.observacao?.trim() || null, status: "aberta", total: 0, createdAt: agora }).returning();
    return { cliente: pessoa, comanda: conta };
  });
}

function calcularSaldo(lancamentos: { tipo: "debito" | "credito"; valorCentavos: number }[]) {
  let saldo = 0;
  for (const item of lancamentos) {
    centavosPositivos(item.valorCentavos, "Lançamento");
    saldo = somarSeguro(saldo, item.tipo === "debito" ? item.valorCentavos : -item.valorCentavos);
  }
  return saldo;
}

export async function obterExtratoComanda(comandaId: number, conexao: Conexao = obterDbPostgres()) {
  idSeguro(comandaId, "Comanda");
  const database = cx(conexao);
  const [cadastro] = await database.select({ comanda, cliente }).from(comanda)
    .leftJoin(cliente, eq(cliente.id, comanda.clienteId)).where(eq(comanda.id, comandaId)).limit(1);
  if (!cadastro) throw new ErroComanda("COMANDA_NAO_ENCONTRADA", "Comanda não encontrada.", 404);
  const { comanda: conta, cliente: pessoa } = cadastro;
  const lancamentos = await database.select().from(comandaLancamento).where(eq(comandaLancamento.comandaId, conta.id)).orderBy(asc(comandaLancamento.id));
  return { comanda: conta, cliente: pessoa ?? undefined, lancamentos, saldoCentavos: calcularSaldo(lancamentos) };
}

// O chamador já verificou a comanda na mesma transação.
export async function calcularSaldoDosLancamentos(comandaId: number, tx: CommandTx) {
  const lancamentos = await tx.select({ tipo: comandaLancamento.tipo, valorCentavos: comandaLancamento.valorCentavos })
    .from(comandaLancamento).where(eq(comandaLancamento.comandaId, comandaId)).orderBy(asc(comandaLancamento.id));
  return calcularSaldo(lancamentos);
}

export async function obterItensComanda(comandaId: number, conexao: Conexao = obterDbPostgres()) {
  idSeguro(comandaId, "Comanda");
  const database = cx(conexao);
  const legados = (await database.select({ item: comandaItem, produto }).from(comandaItem)
    .innerJoin(produto, eq(produto.id, comandaItem.produtoId)).where(eq(comandaItem.comandaId, comandaId)))
    .map(({ item, produto: cadastro }) => ({ ...item, apresentacaoId: null, produto: cadastro, origem: "legado" as const, lancamentoId: null, consumoId: null, acao: { tipo: "item_legado" as const, itemId: item.id } }));
  const linhasCandidatas = await database.select({ parte: rateio, item: consumoItem, produto }).from(rateio)
    .innerJoin(consumoItem, eq(consumoItem.id, rateio.consumoItemId))
    .innerJoin(produto, eq(produto.id, consumoItem.produtoId))
    .where(and(eq(rateio.destino, "comanda"), eq(rateio.comandaId, comandaId)));
  const lancamentoIds = linhasCandidatas.flatMap((linha) => linha.parte.comandaLancamentoId == null ? [] : [linha.parte.comandaLancamentoId]);
  const estornos = lancamentoIds.length
    ? await database.select({ estornaLancamentoId: comandaLancamento.estornaLancamentoId }).from(comandaLancamento).where(inArray(comandaLancamento.estornaLancamentoId, lancamentoIds))
    : [];
  const lancamentosEstornados = new Set(estornos.flatMap((linha) => linha.estornaLancamentoId == null ? [] : [linha.estornaLancamentoId]));
  const linhasNovas = linhasCandidatas.filter((linha) => linha.parte.comandaLancamentoId != null && !lancamentosEstornados.has(linha.parte.comandaLancamentoId));
  const agrupados = new Map<number, (typeof linhasNovas)[number] & { subtotalCentavos: number }>();
  for (const linha of linhasNovas) {
    const anterior = agrupados.get(linha.item.id);
    agrupados.set(linha.item.id, { ...linha, subtotalCentavos: somarSeguro(anterior?.subtotalCentavos ?? 0, linha.parte.valorCentavos) });
  }
  const consumosComAcao = new Set<number>();
  const novos = [...agrupados.values()].map(({ parte, item, produto: cadastro, subtotalCentavos }) => {
    const principal = !consumosComAcao.has(item.consumoId);
    consumosComAcao.add(item.consumoId);
    return {
      id: -item.id, comandaId, produtoId: item.produtoId, apresentacaoId: item.apresentacaoId, quantidade: item.quantidade,
      precoUnitario: item.precoUnitarioCentavos / 100, subtotal: subtotalCentavos / 100, geloNovo: item.geloNovo,
      createdAt: item.createdAt, produto: { ...cadastro, nome: item.nomeProduto, preco: item.precoUnitarioCentavos / 100 }, origem: "consumo" as const,
      lancamentoId: parte.comandaLancamentoId!, consumoId: item.consumoId,
      acao: principal ? { tipo: "consumo_inteiro" as const, consumoId: item.consumoId, lancamentoId: parte.comandaLancamentoId! } : null,
    };
  });
  return [...legados, ...novos].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

export async function removerItemLegado(comandaId: number, itemId: number, removeAll: boolean, conexao: PostgresDb = obterDbPostgres(), agora = new Date()) {
  idSeguro(comandaId, "Comanda"); idSeguro(itemId, "Item");
  return conexao.transaction(async (tx) => {
    await exigirCaixaAberto(tx, agora);
    const [item] = await tx.select().from(comandaItem).where(and(eq(comandaItem.id, itemId), eq(comandaItem.comandaId, comandaId))).limit(1);
    if (!item) throw new ErroComanda("ITEM_NAO_ENCONTRADO", "Item legado não encontrado nesta comanda.", 404);
    if (!Number.isSafeInteger(item.quantidade) || item.quantidade <= 0) throw new ErroComanda("VALOR_INVALIDO", "Quantidade legada inválida.", 409);
    let atualizado = null;
    if (!removeAll && item.quantidade > 1) {
      const precoCentavos = Math.round(item.precoUnitario * 100);
      centavosPositivos(precoCentavos, "Preço legado");
      const subtotalCentavos = precoCentavos * (item.quantidade - 1);
      if (!Number.isSafeInteger(subtotalCentavos)) throw new ErroComanda("VALOR_INVALIDO", "Subtotal legado excede inteiro seguro.");
      [atualizado] = await tx.update(comandaItem).set({ quantidade: item.quantidade - 1, subtotal: subtotalCentavos / 100 }).where(eq(comandaItem.id, item.id)).returning();
    } else {
      await tx.delete(comandaItem).where(eq(comandaItem.id, item.id));
    }
    const saldoCentavos = (await obterExtratoComanda(comandaId, tx)).saldoCentavos;
    await tx.update(comanda).set({ total: saldoCentavos / 100 }).where(eq(comanda.id, comandaId));
    return { item: atualizado, total: saldoCentavos / 100, saldoCentavos };
  });
}

async function sincronizarComanda(comandaId: number, saldoCentavos: number, tx: CommandTx, agora: Date, fecharQuandoZerar = false) {
  if (saldoCentavos < 0) throw new ErroComanda("SALDO_CREDOR", "A operação deixaria a comanda com saldo credor. Estorne recebimentos primeiro.", 409);
  const status = fecharQuandoZerar && saldoCentavos === 0 ? "fechada" as const : "aberta" as const;
  const [conta] = await tx.update(comanda).set({ total: saldoCentavos / 100, status, fechadaAt: status === "fechada" ? agora : null }).where(eq(comanda.id, comandaId)).returning();
  return conta;
}

export type ReceberComandaInput = {
  comandaId: number;
  idempotencyKey: string;
  valorCentavos: number;
  descontoCentavos?: number;
  parcelas: ParcelaInput[];
  valorRecebidoDinheiroCentavos?: number;
};

export async function receberComanda(input: ReceberComandaInput, conexao: PostgresDb = obterDbPostgres(), agora = new Date()) {
  idSeguro(input.comandaId, "Comanda");
  centavosNaoNegativos(input.valorCentavos, "Recebimento");
  const descontoCentavos = input.descontoCentavos ?? 0;
  centavosNaoNegativos(descontoCentavos, "Desconto");
  const totalQuitacaoCentavos = somarSeguro(input.valorCentavos, descontoCentavos);
  centavosPositivos(totalQuitacaoCentavos, "Quitação");
  if (!input.idempotencyKey?.trim()) throw new ErroComanda("VALIDACAO", "Chave de idempotência é obrigatória.");
  if (input.valorCentavos > 0 && !input.parcelas.length) throw new ErroComanda("PAGAMENTO_INVALIDO", "Informe ao menos uma parcela.");
  if (input.valorCentavos === 0 && input.parcelas.length) throw new ErroComanda("PAGAMENTO_INVALIDO", "Não informe parcelas quando não houver valor recebido.");
  let somaParcelas = 0;
  for (const parcela of input.parcelas) {
    centavosPositivos(parcela.valorCentavos, "Parcela");
    if (parcela.formaPagamento === "cartao" && !parcela.tipoCartao) throw new ErroComanda("PAGAMENTO_INVALIDO", "Escolha débito ou crédito para o cartão.");
    if (parcela.formaPagamento !== "cartao" && parcela.tipoCartao) throw new ErroComanda("PAGAMENTO_INVALIDO", "Modalidade de cartão inválida para esta forma de pagamento.");
    somaParcelas = somarSeguro(somaParcelas, parcela.valorCentavos);
  }
  if (somaParcelas !== input.valorCentavos) throw new ErroComanda("PAGAMENTO_INVALIDO", "As parcelas devem somar exatamente o valor recebido.");
  const dinheiro = input.parcelas.filter((p) => p.formaPagamento === "dinheiro").reduce((total, p) => somarSeguro(total, p.valorCentavos), 0);
  if (dinheiro && (!Number.isSafeInteger(input.valorRecebidoDinheiroCentavos) || input.valorRecebidoDinheiroCentavos! < dinheiro)) throw new ErroComanda("PAGAMENTO_INVALIDO", "Valor entregue em dinheiro é insuficiente.");
  if (!dinheiro && input.valorRecebidoDinheiroCentavos !== undefined) throw new ErroComanda("PAGAMENTO_INVALIDO", "Valor entregue exige parcela em dinheiro.");
  return conexao.transaction(async (tx) => {
    const [repetido] = await tx.select().from(recebimento).where(eq(recebimento.idempotencyKey, input.idempotencyKey.trim())).limit(1);
    if (repetido) {
      const partes = await tx.select().from(recebimentoParcela).where(eq(recebimentoParcela.recebimentoId, repetido.id)).orderBy(asc(recebimentoParcela.id));
      const descontos = await tx.select().from(comandaLancamento).where(and(eq(comandaLancamento.comandaId, input.comandaId), eq(comandaLancamento.origemTipo, "desconto_comanda"), eq(comandaLancamento.origemId, repetido.id)));
      const mesma = repetido.comandaId === input.comandaId && repetido.totalCentavos === input.valorCentavos
        && repetido.valorRecebidoDinheiroCentavos === (dinheiro ? input.valorRecebidoDinheiroCentavos! : null)
        && descontos.reduce((total, item) => somarSeguro(total, item.valorCentavos), 0) === descontoCentavos
        && JSON.stringify(partes.map(({ formaPagamento, tipoCartao, valorCentavos }) => ({ formaPagamento, tipoCartao, valorCentavos }))) === JSON.stringify(input.parcelas);
      if (!mesma) throw new ErroComanda("IDEMPOTENCY_CONFLICT", "Esta chave já foi usada com outro recebimento.", 409);
      const extrato = await obterExtratoComanda(input.comandaId, tx);
      return { ...extrato, recebimento: repetido, parcelas: partes, descontoCentavos };
    }
    const extrato = await obterExtratoComanda(input.comandaId, tx);
    if (extrato.comanda.status !== "aberta") throw new ErroComanda("COMANDA_INVALIDA", "A comanda não está aberta.", 409);
    if (totalQuitacaoCentavos > extrato.saldoCentavos) throw new ErroComanda("PAGAMENTO_MAIOR_QUE_SALDO", "Recebimento e desconto não podem superar o saldo da comanda.", 409);
    const caixa = await exigirCaixaAberto(tx, agora);
    const [recibo] = await tx.insert(recebimento).values({ caixaId: caixa.id, comandaId: input.comandaId, idempotencyKey: input.idempotencyKey.trim(), totalCentavos: input.valorCentavos, valorRecebidoDinheiroCentavos: dinheiro ? input.valorRecebidoDinheiroCentavos : null, trocoCentavos: dinheiro ? input.valorRecebidoDinheiroCentavos! - dinheiro : null, status: "confirmado", createdAt: agora }).returning();
    const parcelas = input.parcelas.length ? await tx.insert(recebimentoParcela).values(input.parcelas.map((p) => ({ recebimentoId: recibo.id, ...p }))).returning() : [];
    if (input.valorCentavos > 0) await tx.insert(comandaLancamento).values({ comandaId: input.comandaId, tipo: "credito", valorCentavos: input.valorCentavos, descricao: "Recebimento", origemTipo: "recebimento", origemId: recibo.id, createdAt: agora });
    if (descontoCentavos > 0) await tx.insert(comandaLancamento).values({ comandaId: input.comandaId, tipo: "credito", valorCentavos: descontoCentavos, descricao: "Desconto", origemTipo: "desconto_comanda", origemId: recibo.id, createdAt: agora });
    const saldoCentavos = extrato.saldoCentavos - totalQuitacaoCentavos;
    const conta = await sincronizarComanda(input.comandaId, saldoCentavos, tx, agora, true);
    return { comanda: conta, cliente: extrato.cliente, lancamentos: (await obterExtratoComanda(input.comandaId, tx)).lancamentos, saldoCentavos, recebimento: recibo, parcelas, descontoCentavos };
  });
}

export async function estornarRecebimento(comandaId: number, recebimentoId: number, conexao: PostgresDb = obterDbPostgres(), agora = new Date()) {
  idSeguro(comandaId, "Comanda"); idSeguro(recebimentoId, "Recebimento");
  return conexao.transaction(async (tx) => {
    // O gate atual impede qualquer mutação financeira sem caixa aberto. A
    // validação da sessão original abaixo continua sendo a regra do estorno.
    await exigirCaixaAberto(tx, agora);
    const [recibo] = await tx.select().from(recebimento).where(and(eq(recebimento.id, recebimentoId), eq(recebimento.comandaId, comandaId))).limit(1);
    if (!recibo) throw new ErroComanda("RECEBIMENTO_NAO_ENCONTRADO", "Recebimento não encontrado.", 404);
    if (recibo.status === "estornado") return { ...(await obterExtratoComanda(comandaId, tx)), recebimento: recibo };
    const [caixa] = await tx.select().from(caixaSessao).where(eq(caixaSessao.id, recibo.caixaId)).limit(1);
    if (!caixa || caixa.status !== "aberto") throw new ErroComanda("CAIXA_FECHADO", "Não é possível estornar um recebimento depois do fechamento do caixa.", 409);
    const creditos = await tx.select().from(comandaLancamento).where(and(eq(comandaLancamento.comandaId, comandaId), eq(comandaLancamento.origemId, recibo.id), inArray(comandaLancamento.origemTipo, ["recebimento", "desconto_comanda"])));
    if (!creditos.length) throw new ErroComanda("INTEGRIDADE", "Crédito do recebimento ou desconto não encontrado.", 409);
    for (const credito of creditos) {
      const [jaEstornado] = await tx.select().from(comandaLancamento).where(eq(comandaLancamento.estornaLancamentoId, credito.id)).limit(1);
      if (!jaEstornado) await tx.insert(comandaLancamento).values({ comandaId, tipo: "debito", valorCentavos: credito.valorCentavos, descricao: credito.origemTipo === "desconto_comanda" ? "Estorno de desconto" : "Estorno de recebimento", origemTipo: "estorno_recebimento", origemId: recibo.id, estornaLancamentoId: credito.id, createdAt: agora });
    }
    await tx.update(recebimento).set({ status: "estornado", estornadoAt: agora }).where(eq(recebimento.id, recibo.id));
    const saldoCentavos = (await obterExtratoComanda(comandaId, tx)).saldoCentavos;
    const conta = await sincronizarComanda(comandaId, saldoCentavos, tx, agora);
    return { ...(await obterExtratoComanda(comandaId, tx)), comanda: conta, recebimento: { ...recibo, status: "estornado" as const, estornadoAt: agora } };
  });
}

async function estornarCobrancaNaTransacao(comandaId: number, lancamentoId: number, tx: CommandTx, agora: Date) {
    const [debito] = await tx.select().from(comandaLancamento).where(and(eq(comandaLancamento.id, lancamentoId), eq(comandaLancamento.comandaId, comandaId))).limit(1);
    if (!debito || debito.tipo !== "debito" || debito.origemTipo !== "consumo" || !debito.origemId) throw new ErroComanda("COBRANCA_INVALIDA", "Cobrança de consumo não encontrada.", 404);
    const [reversao] = await tx.select().from(comandaLancamento).where(eq(comandaLancamento.estornaLancamentoId, debito.id)).limit(1);
    if (reversao) {
      const [registro] = await tx.select().from(consumo).where(eq(consumo.id, debito.origemId)).limit(1);
      const debitosOriginais = await tx.select().from(comandaLancamento).where(and(eq(comandaLancamento.origemTipo, "consumo"), eq(comandaLancamento.origemId, debito.origemId)));
      const movimentosOriginais = await tx.select().from(movimentoEstoque).where(and(eq(movimentoEstoque.origemTipo, "consumo"), eq(movimentoEstoque.origemId, debito.origemId)));
      const idsDebitos = debitosOriginais.map((item) => item.id);
      const idsMovimentos = movimentosOriginais.map((item) => item.id);
      const estornosFinanceiros = idsDebitos.length
        ? await tx.select({ estornaLancamentoId: comandaLancamento.estornaLancamentoId }).from(comandaLancamento).where(inArray(comandaLancamento.estornaLancamentoId, idsDebitos))
        : [];
      const estornosEstoque = idsMovimentos.length
        ? await tx.select({ movimentoEstornadoId: movimentoEstoque.movimentoEstornadoId }).from(movimentoEstoque).where(inArray(movimentoEstoque.movimentoEstornadoId, idsMovimentos))
        : [];
      const debitosEstornados = new Set(estornosFinanceiros.flatMap((item) => item.estornaLancamentoId == null ? [] : [item.estornaLancamentoId]));
      const movimentosEstornados = new Set(estornosEstoque.flatMap((item) => item.movimentoEstornadoId == null ? [] : [item.movimentoEstornadoId]));
      const financeiroCompleto = idsDebitos.every((id) => debitosEstornados.has(id));
      const estoqueCompleto = idsMovimentos.every((id) => movimentosEstornados.has(id));
      if (registro?.status !== "estornado" || !financeiroCompleto || !estoqueCompleto) throw new ErroComanda("INTEGRIDADE", "A cobrança possui estorno parcial inconsistente.", 409);
      return obterExtratoComanda(comandaId, tx);
    }
    const extrato = await obterExtratoComanda(comandaId, tx);
    if (extrato.saldoCentavos - debito.valorCentavos < 0) throw new ErroComanda("ESTORNE_RECEBIMENTOS", "Estorne recebimentos antes de remover esta cobrança.", 409);
    const [registro] = await tx.select().from(consumo).where(eq(consumo.id, debito.origemId)).limit(1);
    if (!registro || registro.status !== "concluido") throw new ErroComanda("CONSUMO_INVALIDO", "Consumo concluído não encontrado.", 409);
    const partes = (await tx.select({ parte: rateio }).from(rateio).innerJoin(consumoItem, eq(consumoItem.id, rateio.consumoItemId)).where(eq(consumoItem.consumoId, registro.id))).map((linha) => linha.parte);
    if (!partes.length || partes.some((parte) => !Number.isSafeInteger(parte.valorCentavos) || parte.valorCentavos <= 0 || parte.destino !== "comanda" || parte.comandaId !== comandaId || !parte.comandaLancamentoId)) {
      throw new ErroComanda("CONSUMO_COMPARTILHADO", "Este consumo possui rateio compartilhado ou ambíguo e não pode ser removido por uma única comanda.", 409);
    }
    const todosDebitos = await tx.select().from(comandaLancamento).where(and(eq(comandaLancamento.origemTipo, "consumo"), eq(comandaLancamento.origemId, registro.id)));
    const ativos = [] as typeof todosDebitos;
    for (const item of todosDebitos) { const [estorno] = await tx.select().from(comandaLancamento).where(eq(comandaLancamento.estornaLancamentoId, item.id)).limit(1); if (!estorno) ativos.push(item); }
    const [pagamentoImediato] = await tx.select().from(recebimento).where(and(eq(recebimento.consumoId, debito.origemId), eq(recebimento.status, "confirmado"))).limit(1);
    const somarValores = (valores: number[]) => valores.reduce((total, valor) => somarSeguro(total, valor), 0);
    const idsRateio = [...partes.map((parte) => parte.comandaLancamentoId!)].sort((a, b) => a - b);
    const idsAtivos = [...ativos.map((item) => item.id)].sort((a, b) => a - b);
    if (pagamentoImediato || ativos.some((item) => item.comandaId !== comandaId || item.tipo !== "debito")
      || JSON.stringify(idsRateio) !== JSON.stringify(idsAtivos)
      || somarValores(partes.map((parte) => parte.valorCentavos)) !== registro.totalFinalCentavos
      || somarValores(ativos.map((item) => item.valorCentavos)) !== registro.totalFinalCentavos) {
      throw new ErroComanda("CONSUMO_COMPARTILHADO", "O consumo completo não pertence exclusivamente a esta comanda.", 409);
    }
    const saldoApos = extrato.saldoCentavos - registro.totalFinalCentavos;
    if (saldoApos < 0) throw new ErroComanda("ESTORNE_RECEBIMENTOS", "Estorne recebimentos antes de remover este consumo.", 409);
    const movimentos = await tx.select().from(movimentoEstoque).where(and(eq(movimentoEstoque.origemTipo, "consumo"), eq(movimentoEstoque.origemId, debito.origemId)));
    for (const movimento of movimentos) {
      const [estorno] = await tx.select().from(movimentoEstoque).where(eq(movimentoEstoque.movimentoEstornadoId, movimento.id)).limit(1);
      if (estorno) throw new ErroComanda("INTEGRIDADE", "O estoque desta cobrança já possui estorno sem reversão financeira correspondente.", 409);
      const quantidadeBase = -movimento.quantidadeBase;
      if (!Number.isSafeInteger(quantidadeBase) || quantidadeBase === 0) throw new ErroComanda("VALOR_INVALIDO", "Movimento de estoque inválido.");
      await tx.insert(movimentoEstoque).values({ produtoId: movimento.produtoId, tipoSaldo: movimento.tipoSaldo, quantidadeBase, tipoMovimento: "estorno", origemTipo: "consumo_estorno", origemId: debito.origemId, movimentoEstornadoId: movimento.id, observacao: `Estorno da cobrança ${debito.id}`, createdAt: agora });
    }
    for (const item of ativos) await tx.insert(comandaLancamento).values({ comandaId, tipo: "credito", valorCentavos: item.valorCentavos, descricao: `Estorno: ${item.descricao}`, origemTipo: "estorno_consumo", origemId: registro.id, estornaLancamentoId: item.id, createdAt: agora });
    await tx.update(consumo).set({ status: "estornado", estornadoAt: agora }).where(eq(consumo.id, debito.origemId));
    await sincronizarComanda(comandaId, saldoApos, tx, agora);
    return obterExtratoComanda(comandaId, tx);
}

export async function removerCobranca(comandaId: number, lancamentoId: number, conexao: PostgresDb = obterDbPostgres(), agora = new Date()) {
  idSeguro(comandaId, "Comanda"); idSeguro(lancamentoId, "Lançamento");
  return conexao.transaction(async (tx) => {
    await exigirCaixaAberto(tx, agora);
    return estornarCobrancaNaTransacao(comandaId, lancamentoId, tx, agora);
  });
}

export async function cancelarComanda(comandaId: number, conexao: PostgresDb = obterDbPostgres(), agora = new Date()) {
  idSeguro(comandaId, "Comanda");
  return conexao.transaction(async (tx) => {
    await exigirCaixaAberto(tx, agora);
    const extratoInicial = await obterExtratoComanda(comandaId, tx);
    if (extratoInicial.comanda.status !== "aberta") throw new ErroComanda("COMANDA_INVALIDA", "Somente comandas abertas podem ser canceladas.", 409);
    const recebimentosAtivos = await tx.select().from(recebimento).where(and(eq(recebimento.comandaId, comandaId), eq(recebimento.status, "confirmado")));
    if (recebimentosAtivos.length) throw new ErroComanda("RECEBIMENTO_ATIVO", "Estorne os recebimentos confirmados antes de cancelar a comanda.", 409);

    const estornados = new Set<number>();
    for (const lancamento of extratoInicial.lancamentos) {
      if (lancamento.tipo !== "debito" || lancamento.origemTipo !== "consumo" || !lancamento.origemId || estornados.has(lancamento.origemId)) continue;
      await estornarCobrancaNaTransacao(comandaId, lancamento.id, tx, agora);
      estornados.add(lancamento.origemId);
    }

    const extratoFinal = await obterExtratoComanda(comandaId, tx);
    const ativas = extratoFinal.lancamentos.filter((item) => !item.estornaLancamentoId && !extratoFinal.lancamentos.some((outro) => outro.estornaLancamentoId === item.id));
    if (extratoFinal.saldoCentavos !== 0 || ativas.length) throw new ErroComanda("HISTORICO_ATIVO", "Esta comanda possui lançamentos que não podem ser estornados automaticamente.", 409);
    const [conta] = await tx.update(comanda).set({ status: "cancelada", total: 0, fechadaAt: agora }).where(eq(comanda.id, comandaId)).returning();
    return { ...extratoFinal, comanda: conta };
  });
}
