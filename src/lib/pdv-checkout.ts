import { dividirIgualmente, validarRateio } from "@/lib/domain/money";
import type { FormaPagamento } from "@/db/schema";

export type DestinoCheckout =
  | { tipo: "imediato"; label: string }
  | { tipo: "comanda"; label: string; comandaId: number }
  | { tipo: "novo_cliente"; label: string; nome: string; telefone?: string; referencia: string };

export type ParteCheckout = { id: string; valorCentavos: number; destino: DestinoCheckout };
export type ParcelaCheckout = { formaPagamento: FormaPagamento; valorCentavos: number };

export function escaparHtml(valor: string) {
  return valor.replace(/[&<>"']/g, (caractere) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[caractere]!);
}

export function rotuloPrecoApresentacao(nome: string, precoCentavos: number | null, precoProdutoReais: number) {
  const efetivo = precoCentavos ?? Math.round(precoProdutoReais * 100);
  if (!Number.isSafeInteger(efetivo) || efetivo <= 0) throw new RangeError("Preço efetivo da apresentação inválido.");
  return `${nome} · ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(efetivo / 100)}${precoCentavos == null ? " (padrão)" : ""}`;
}

export function rotuloPublicoComprovante(createdAt?: string | null) {
  const data = createdAt ? new Date(createdAt) : new Date();
  return `Venda realizada em ${data.toLocaleString("pt-BR")}`;
}

export function criarDivisaoIgual(totalCentavos: number, quantidade: number): number[] {
  return dividirIgualmente(totalCentavos, quantidade);
}

export function validarDivisao(totalCentavos: number, partes: ParteCheckout[]) {
  validarRateio(totalCentavos, partes.map((parte) => parte.valorCentavos));
  for (const parte of partes) {
    if (parte.destino.tipo === "comanda" && (!Number.isSafeInteger(parte.destino.comandaId) || parte.destino.comandaId <= 0)) {
      throw new RangeError("Selecione uma comanda aberta para cada parte anotada.");
    }
    if (parte.destino.tipo === "novo_cliente" && !parte.destino.nome.trim()) {
      throw new RangeError("Informe o nome do novo cliente.");
    }
  }
}

/** Distribui as partes do pedido pelos itens sem perder um centavo. */
export function alocarPartesNosItens(subtotais: number[], partes: ParteCheckout[]) {
  const total = subtotais.reduce((soma, valor) => soma + valor, 0);
  validarRateio(total, partes.map((parte) => parte.valorCentavos));
  if (subtotais.some((valor) => !Number.isSafeInteger(valor) || valor < 0)) throw new RangeError("Subtotal de item inválido.");

  const restantes = partes.map((parte) => parte.valorCentavos);
  return subtotais.map((subtotal) => {
    let pendente = subtotal;
    const rateios: { parteId: string; valorCentavos: number }[] = [];
    for (let indice = 0; indice < partes.length && pendente > 0; indice++) {
      const valor = Math.min(pendente, restantes[indice]);
      if (valor > 0) rateios.push({ parteId: partes[indice].id, valorCentavos: valor });
      restantes[indice] -= valor;
      pendente -= valor;
    }
    if (pendente !== 0) throw new RangeError("Não foi possível distribuir o rateio pelos itens.");
    return rateios;
  });
}

export function validarParcelas(imediatoCentavos: number, parcelas: ParcelaCheckout[], entregueDinheiroCentavos?: number) {
  if (imediatoCentavos === 0) {
    if (parcelas.length) throw new RangeError("Não informe parcelas sem pagamento imediato.");
    return { dinheiroCentavos: 0, trocoCentavos: 0 };
  }
  validarRateio(imediatoCentavos, parcelas.map((parcela) => parcela.valorCentavos));
  const dinheiroCentavos = parcelas.filter((p) => p.formaPagamento === "dinheiro").reduce((s, p) => s + p.valorCentavos, 0);
  if (!Number.isSafeInteger(dinheiroCentavos)) throw new RangeError("Total em dinheiro inválido.");
  if (dinheiroCentavos > 0) {
    if (!Number.isSafeInteger(entregueDinheiroCentavos) || entregueDinheiroCentavos! < dinheiroCentavos) {
      throw new RangeError("O valor entregue em dinheiro é insuficiente.");
    }
  } else if (entregueDinheiroCentavos !== undefined) {
    throw new RangeError("Valor entregue exige uma parcela em dinheiro.");
  }
  return { dinheiroCentavos, trocoCentavos: dinheiroCentavos ? entregueDinheiroCentavos! - dinheiroCentavos : 0 };
}

