"use client";

import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRegistrarEntrada } from "@/hooks/use-estoque";
import { gerarUuidSeguro } from "@/lib/browser-safe";
import type { ProdutoAPI } from "@/types";
import { prepararTentativaCompra, resultadoPertenceAoDraft, type TentativaCompra } from "./purchase-draft";

function hojeLocal() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
function normalizarBusca(texto: string) { return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR"); }

export function StockEntryForm({ produtos, onSuccess }: { produtos: ProdutoAPI[]; onSuccess?: () => void }) {
  const [tipo, setTipo] = useState<"saldo_inicial" | "compra">("saldo_inicial");
  const [produtoId, setProdutoId] = useState(0);
  const [buscaProduto, setBuscaProduto] = useState("");
  const [sugestoesAbertas, setSugestoesAbertas] = useState(false);
  const [apresentacaoId, setApresentacaoId] = useState(0);
  const [quantidade, setQuantidade] = useState(1);
  const [custo, setCusto] = useState("");
  const [data, setData] = useState(hojeLocal);
  const [observacao, setObservacao] = useState("");
  const tentativaCompra = useRef<TentativaCompra | null>(null);
  const versaoDraft = useRef(0);
  const envioAtivo = useRef(false);
  const [bloqueadoLocal, setBloqueadoLocal] = useState(false);
  const mutation = useRegistrarEntrada();
  const bloqueado = bloqueadoLocal || mutation.isPending;
  const alterarDraft = (alterar: () => void) => { if (envioAtivo.current) return; versaoDraft.current += 1; alterar(); };
  const limpar = () => { if (envioAtivo.current) return; versaoDraft.current += 1; setProdutoId(0); setBuscaProduto(""); setSugestoesAbertas(false); setApresentacaoId(0); setQuantidade(1); setCusto(""); setData(hojeLocal()); setObservacao(""); tentativaCompra.current = null; };
  const selecionado = produtos.find((p) => p.id === produtoId);
  const apresentacoes = (selecionado?.apresentacoes ?? []).filter((a) => a.ativo);
  const termoBusca = normalizarBusca(buscaProduto.trim());
  const sugestoes = termoBusca ? produtos.filter((produto) => normalizarBusca(`${produto.nome} ${produto.marca ?? ""} ${produto.codigoBarras ?? ""}`).includes(termoBusca)).slice(0, 8) : [];
  const selecionarProduto = (produto: ProdutoAPI) => alterarDraft(() => { setProdutoId(produto.id); setBuscaProduto(produto.nome); setApresentacaoId(produto.apresentacoes?.find((apresentacao) => apresentacao.ativo)?.id ?? 0); setSugestoesAbertas(false); });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (envioAtivo.current) return;
    envioAtivo.current = true;
    setBloqueadoLocal(true);
    const versaoEnviada = versaoDraft.current;
    const item = { produtoId, apresentacaoId, quantidade };
    const pedido = { data, custoTotalCentavos: Math.round(Number(custo) * 100), observacao, itens: [item] };
    try {
      if (tipo === "compra") {
        const tentativa = prepararTentativaCompra(pedido, tentativaCompra.current, gerarUuidSeguro);
        tentativaCompra.current = tentativa;
        await mutation.mutateAsync({ tipo, idempotencyKey: tentativa.idempotencyKey, ...pedido });
      }
      else await mutation.mutateAsync({ tipo, ...item, observacao });
      if (resultadoPertenceAoDraft(versaoEnviada, versaoDraft.current)) {
        toast.success(tipo === "compra" ? "Compra e estoque registrados" : "Saldo inicial registrado");
        versaoDraft.current += 1;
        setQuantidade(1); setCusto(""); setObservacao(""); tentativaCompra.current = null;
        onSuccess?.();
      }
    } catch (error) {
      if (resultadoPertenceAoDraft(versaoEnviada, versaoDraft.current)) {
        if (error instanceof Error && (error as Error & { code?: string }).code === "IDEMPOTENCY_CONFLICT") {
          tentativaCompra.current = prepararTentativaCompra(pedido, null, gerarUuidSeguro);
          toast.error("Os dados mudaram para uma chave já usada. Revise a compra e envie novamente como nova operação.");
        } else toast.error(error instanceof Error ? error.message : "Erro na entrada");
      }
    } finally { envioAtivo.current = false; setBloqueadoLocal(false); }
  };
  return <form onSubmit={submit} className="rounded-xl border border-border bg-surface-elevated p-4 space-y-3">
    <fieldset disabled={bloqueado} className="space-y-3">
    <h2 className="font-semibold text-sm">Entrada de estoque</h2>
    <div className="flex gap-4 text-sm"><label><input type="radio" name="tipo-entrada" checked={tipo === "saldo_inicial"} onChange={() => alterarDraft(() => setTipo("saldo_inicial"))} /> Saldo inicial</label><label><input type="radio" name="tipo-entrada" checked={tipo === "compra"} onChange={() => alterarDraft(() => setTipo("compra"))} /> Compra</label></div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <div className="relative"><Input aria-label="Buscar produto para entrada" placeholder="Buscar produto, marca ou código" value={buscaProduto} onFocus={() => setSugestoesAbertas(true)} onChange={(event) => alterarDraft(() => { setBuscaProduto(event.target.value); setProdutoId(0); setApresentacaoId(0); setSugestoesAbertas(true); })} />{sugestoesAbertas && termoBusca && <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-border bg-surface-elevated p-1 shadow-xl" role="listbox" aria-label="Sugestões de produtos">{sugestoes.length ? sugestoes.map((produto) => <button key={produto.id} type="button" role="option" aria-selected={produto.id === produtoId} className="flex w-full flex-col rounded px-2 py-2 text-left text-sm hover:bg-gold/10 focus:bg-gold/10" onMouseDown={(event) => event.preventDefault()} onClick={() => selecionarProduto(produto)}><span className="text-text-primary">{produto.nome}</span><span className="text-xs text-text-muted">{[produto.marca, produto.codigoBarras].filter(Boolean).join(" · ") || "Produto cadastrado"}</span></button>) : <p className="px-2 py-3 text-sm text-text-muted">Nenhum produto encontrado.</p>}</div>}{selecionado && <p className="mt-1 text-xs text-text-muted">Selecionado: <span className="font-medium text-text-primary">{selecionado.nome}</span></p>}</div>
      <select aria-label="Apresentação da entrada" required className="h-9 rounded-md border border-border bg-surface px-2 text-sm" value={apresentacaoId || ""} onChange={(e) => alterarDraft(() => setApresentacaoId(Number(e.target.value)))}><option value="">Apresentação</option>{apresentacoes.map((a) => <option key={a.id} value={a.id}>{a.nome} ({a.fatorBase} {a.tipoSaldo === "volume_aberto_ml" ? "ml" : "un."})</option>)}</select>
      <Input aria-label="Quantidade de apresentações" type="number" required min="1" step="1" value={quantidade} onChange={(e) => alterarDraft(() => setQuantidade(Number(e.target.value)))} />
      {tipo === "compra" && <><Input aria-label="Data da compra" type="date" required value={data} onChange={(e) => alterarDraft(() => setData(e.target.value))} /><Input aria-label="Custo total em reais" type="number" required min="0.01" step="0.01" placeholder="Custo total (R$)" value={custo} onChange={(e) => alterarDraft(() => setCusto(e.target.value))} /></>}
      <Input aria-label="Observação da entrada" placeholder="Observação opcional" value={observacao} onChange={(e) => alterarDraft(() => setObservacao(e.target.value))} />
    </div>
    <Button type="submit" size="sm" disabled={bloqueado || !produtoId || !apresentacaoId}>Registrar {tipo === "compra" ? "compra" : "saldo inicial"}</Button>
    <Button type="button" variant="outline" size="sm" className="ml-2" disabled={bloqueado} onClick={limpar}>Limpar</Button>
    </fieldset>
  </form>;
}
