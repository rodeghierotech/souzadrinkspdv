import type {
  Produto,
  Comanda,
  ComandaItem,
  Categoria,
  StatusComanda,
  UnidadeApresentacao,
  TipoEstoque,
  TipoCartao,
  TipoSaldoEstoque,
  TipoMovimentoEstoque,
  DestinoRateio,
  StatusCaixa,
  TipoLancamentoComanda,
  StatusConsumo,
  StatusRecebimento,
  Cliente,
  ProdutoApresentacao,
  FichaTecnicaItem,
  MovimentoEstoque,
  CaixaSessao,
  Consumo,
  ConsumoItem,
  ConsumoItemIngrediente,
  ComandaLancamento,
  Rateio,
  Recebimento,
  RecebimentoParcela,
  CompraEstoque,
  CompraEstoqueItem,
  Despesa,
} from "@/db/schema.postgres";

export type {
  Produto, Comanda, ComandaItem, Categoria, StatusComanda,
  UnidadeApresentacao, TipoEstoque, TipoCartao, TipoSaldoEstoque, TipoMovimentoEstoque,
  DestinoRateio, StatusCaixa, TipoLancamentoComanda, StatusConsumo, StatusRecebimento,
  Cliente, ProdutoApresentacao, FichaTecnicaItem, MovimentoEstoque, CaixaSessao,
  Consumo, ConsumoItem, ConsumoItemIngrediente, ComandaLancamento, Rateio,
  Recebimento, RecebimentoParcela, CompraEstoque, CompraEstoqueItem, Despesa,
};

// ─── API serializa Date → string ISO via JSON ────────────────────────────────
// Drizzle retorna Date objects no servidor. Ao passar pela API route (JSON.stringify),
// os campos Date viram strings ISO. No cliente, React Query entrega essas strings.
// Por isso todos os campos de data aqui são "string | null" (não Date).

export type DateISO = string | null;

export interface ProdutoAPI {
  id: number;
  nome: string;
  preco: number;
  custoCentavos: number | null;
  codigoBarras: string | null;
  categoria: Categoria;
  marca: string | null;
  tipoEstoque: TipoEstoque;
  conteudoEmbalagemMl: number | null;
  volumeDoseMl: number | null;
  estoqueMinimo: number;
  ativo: boolean;
  createdAt: DateISO;
  updatedAt: DateISO;
  apresentacoes?: ProdutoApresentacaoAPI[];
}

export interface ProdutoApresentacaoAPI {
  id: number;
  produtoId: number;
  nome: string;
  unidade: UnidadeApresentacao;
  tipoSaldo: TipoSaldoEstoque;
  fatorBase: number;
  precoCentavos: number | null;
  ativo: boolean;
  createdAt: DateISO;
}

export interface ComandaItemAPI {
  id: number;
  comandaId: number;
  produtoId: number;
  apresentacaoId?: number | null;
  quantidade: number;
  precoUnitario: number;
  subtotal: number;
  geloNovo?: boolean | null;
  createdAt: DateISO;
  produto: ProdutoAPI;
  origem?: "legado" | "consumo";
  lancamentoId?: number | null;
  consumoId?: number | null;
  acao?:
    | { tipo: "item_legado"; itemId: number }
    | { tipo: "consumo_inteiro"; consumoId: number; lancamentoId: number }
    | null;
}

export interface ComandaAPI {
  id: number;
  identificador: string;
  clienteId: number | null;
  status: StatusComanda;
  total: number;
  observacao: string | null;
  createdAt: DateISO;
  fechadaAt: DateISO;
  itens: ComandaItemAPI[];
  saldoCentavos?: number;
  cliente?: ClienteAPI | null;
  lancamentos?: ComandaLancamentoAPI[];
}

export interface ClienteAPI {
  id: number;
  nome: string;
  telefone: string | null;
  ativo: boolean;
  createdAt: DateISO;
  updatedAt: DateISO;
}

export interface ComandaLancamentoAPI {
  id: number;
  comandaId: number;
  tipo: TipoLancamentoComanda;
  valorCentavos: number;
  descricao: string;
  origemTipo: string;
  origemId: number | null;
  estornaLancamentoId: number | null;
  createdAt: DateISO;
}

// Aliases de conveniência
export type ComandaComItens = ComandaAPI;

export interface ProdutoInput {
  nome: string;
  preco: number;
  custoCentavos?: number | null;
  codigoBarras?: string;
  categoria: Categoria;
  marca?: string | null;
  tipoEstoque?: TipoEstoque;
  conteudoEmbalagemMl?: number | null;
  volumeDoseMl?: number | null;
  estoqueMinimo?: number;
  apresentacoes?: { id?: number; nome: string; unidade: UnidadeApresentacao; fatorBase: number; precoCentavos?: number | null; ativo: boolean }[];
}

export interface ComandaItemInput {
  produtoId: number;
  quantidade: number;
}

export interface ApiResponse<T> {
  data?: T;
  error?: string;
}

// Valores monetários do PDV integrado são sempre inteiros em centavos.
// Conversão para R$ deve ocorrer apenas no limite da interface.
export type ValorCentavos = number;

export type PdvApiError =
  | { ok: false; code: "CAIXA_FECHADO"; error: string }
  | { ok: false; code: "RATEIO_INVALIDO"; error: string }
  | { ok: false; code: "ABERTURA_EMBALAGEM_NECESSARIA"; error: string; produtoId?: number }
  | { ok: false; code: "ESTOQUE_NEGATIVO_CONFIRMAR"; error: string; produtoId?: number }
  | { ok: false; code: "OPERACAO_REPETIDA"; error: string; operacaoId?: number };

export type PdvApiResponse<T> = { ok: true; data: T } | PdvApiError;
