/**
 * gerar-comprovante.ts
 *
 * Função reutilizável de geração de comprovante de impressão.
 * Funciona para qualquer origem: comanda fechada, venda rápida ou reimprimir do histórico.
 * Não depende de React — pode ser chamada de qualquer lugar no cliente.
 */

export interface ItemComprovante {
  nome: string;
  quantidade: number;
  preco: number; // preço unitário
}

export interface DadosComprovante {
  identificador: string;
  itens: ItemComprovante[];
  /** Subtotal bruto antes de descontos manuais (se não informado, usa total) */
  subtotal?: number;
  /** Desconto manual aplicado (R$) */
  desconto?: number;
  /** Label do desconto: "10%" ou "R$ 5,00" etc. */
  descontoLabel?: string;
  /** Total final (com desconto) */
  total: number;
  pagamento?: string;
  valorRecebido?: number;
  troco?: number;
  data: string | Date | null | undefined;
  observacao?: string | null;
}

// ─── Formatação local ─────────────────────────────────────────────────────────

function fmt(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function fmtData(d: string | Date | null | undefined): string {
  if (!d) return new Date().toLocaleString("pt-BR");
  try {
    return new Date(d).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return new Date().toLocaleString("pt-BR");
  }
}

const FORMA_LABEL: Record<string, string> = {
  dinheiro: "💵 Dinheiro",
  cartao: "💳 Cartão",
  pix: "📱 Pix",
};

// ─── Gerar HTML do comprovante ────────────────────────────────────────────────

function buildHTML(dados: DadosComprovante): string {
  const subtotal = dados.subtotal ?? dados.total;
  const temDesconto = dados.desconto != null && dados.desconto > 0;
  const formaLabel = dados.pagamento
    ? (FORMA_LABEL[dados.pagamento] ?? dados.pagamento)
    : null;

  const itensHTML = dados.itens
    .map(
      (item) => `
    <div class="item">
      <span class="item-nome">${item.nome}</span>
      <span class="item-qtd">${item.quantidade}x</span>
      <span class="item-preco">${fmt(item.preco * item.quantidade)}</span>
    </div>
    <div class="item-detalhe">&nbsp;&nbsp;${item.quantidade}x ${fmt(item.preco)}</div>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Comprovante — ${dados.identificador}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Courier New', Courier, monospace;
      font-size: 13px;
      color: #000;
      background: #fff;
      padding: 16px;
      max-width: 380px;
      margin: 0 auto;
    }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .hr-dash { border-top: 1px dashed #555; margin: 8px 0; }
    .hr-solid { border-top: 2px solid #000; margin: 8px 0; }
    .row { display: flex; justify-content: space-between; margin: 3px 0; }
    .item { display: flex; justify-content: space-between; align-items: baseline; margin: 4px 0 0; }
    .item-nome { flex: 1; white-space: normal; word-break: break-word; padding-right: 6px; }
    .item-qtd { color: #555; min-width: 24px; text-align: right; padding-right: 6px; }
    .item-preco { min-width: 64px; text-align: right; font-weight: bold; }
    .item-detalhe { font-size: 11px; color: #666; margin-bottom: 2px; }
    .title { font-size: 18px; font-weight: bold; letter-spacing: 2px; }
    .subtitle { font-size: 11px; color: #555; }
    .total-row { font-size: 15px; font-weight: bold; }
    .total-final-row { font-size: 16px; font-weight: bold; }
    .desconto-row { color: #c00; }
    .troco-row { font-size: 14px; font-weight: bold; }
    .footer { font-size: 11px; color: #555; margin-top: 6px; }
    .obs { font-style: italic; color: #555; font-size: 11px; margin-top: 2px; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="center">
    <div class="title">SANTA ADEGA</div>
    <div class="subtitle">Bebidas &amp; Conveniência</div>
  </div>

  <div class="hr-dash"></div>

  <div class="row">
    <span>Comanda:</span>
    <span class="bold">${dados.identificador}</span>
  </div>
  <div class="row">
    <span>Data/Hora:</span>
    <span>${fmtData(dados.data)}</span>
  </div>
  ${dados.observacao ? `<div class="obs">Obs: ${dados.observacao}</div>` : ""}

  <div class="hr-solid"></div>
  <div class="bold" style="margin-bottom:4px">ITENS</div>

  ${itensHTML}

  <div class="hr-solid"></div>

  ${
    temDesconto
      ? `
  <div class="row">
    <span>Subtotal</span>
    <span>${fmt(subtotal)}</span>
  </div>
  <div class="row desconto-row">
    <span>Desconto${dados.descontoLabel ? ` (${dados.descontoLabel})` : ""}</span>
    <span>-${fmt(dados.desconto!)}</span>
  </div>
  <div class="hr-dash"></div>
  <div class="row total-final-row">
    <span>TOTAL FINAL</span>
    <span>${fmt(dados.total)}</span>
  </div>`
      : `
  <div class="row total-row">
    <span>TOTAL</span>
    <span>${fmt(dados.total)}</span>
  </div>`
  }

  ${
    formaLabel
      ? `
  <div class="hr-dash"></div>
  <div class="row">
    <span>Pagamento:</span>
    <span class="bold">${formaLabel}</span>
  </div>
  ${
    dados.valorRecebido != null
      ? `<div class="row">
    <span>Valor recebido:</span>
    <span>${fmt(dados.valorRecebido)}</span>
  </div>
  <div class="row troco-row">
    <span>TROCO:</span>
    <span>${fmt(dados.troco ?? 0)}</span>
  </div>`
      : ""
  }`
      : ""
  }

  <div class="hr-solid"></div>
  <div class="center footer">
    <div>🍺 Obrigado pela preferência!</div>
    <div>Volte sempre — Santa Adega</div>
  </div>
</body>
</html>`;
}

// ─── API pública ──────────────────────────────────────────────────────────────

/**
 * Abre uma janela de impressão com o comprovante formatado.
 * Chame direto de qualquer evento de clique — sem dependências de React.
 *
 * @example
 * gerarComprovante({
 *   identificador: "Mesa 5",
 *   itens: [{ nome: "Heineken", quantidade: 2, preco: 12 }],
 *   total: 24,
 *   pagamento: "dinheiro",
 *   troco: 6,
 *   valorRecebido: 30,
 *   data: comanda.fechadaAt ?? comanda.createdAt,
 * });
 */
export function gerarComprovante(dados: DadosComprovante): void {
  const html = buildHTML(dados);
  const win = window.open("", "_blank", "width=420,height=750");
  if (!win) {
    alert("Permita pop-ups para imprimir o comprovante.");
    return;
  }
  win.document.write(html);
  win.document.close();
  win.focus();
  // Pequeno delay garante que estilos carregaram antes do print dialog
  setTimeout(() => {
    win.print();
    win.close();
  }, 300);
}
