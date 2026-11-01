import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { ErroVenda, finalizarConsumo } from "@/lib/services/sales-service";
import { ErroCaixaFechado } from "@/lib/services/cash-register-service";
import { ErroComanda, obterExtratoComanda, removerCobranca, removerItemLegado } from "@/lib/services/command-service";

async function checkAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
}

const addItemSchema = z.object({
  produtoId: z.number().int().positive(),
  apresentacaoId: z.number().int().positive().optional(),
  quantidade: z.number().int().positive().default(1),
  geloNovo: z.boolean().optional(),
  idempotencyKey: z.string().trim().min(1),
  confirmacoes: z.array(z.any()).optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  let idempotencyKey: string | undefined;
  try {
    await checkAuth();
    const { id } = await params;
    const comandaId = Number(id);

    const body = await request.json();
    idempotencyKey = typeof body?.idempotencyKey === "string" ? body.idempotencyKey : undefined;
    const parsed = addItemSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, code: "VALIDACAO", error: parsed.error.errors[0].message, idempotencyKey },
        { status: 400 }
      );
    }
    const cmd = await obterExtratoComanda(comandaId);
    if (cmd.comanda.status !== "aberta") return NextResponse.json({ ok: false, code: "COMANDA_INVALIDA", error: "Comanda não está aberta", idempotencyKey }, { status: 409 });
    const resultado = await finalizarConsumo({
      idempotencyKey: parsed.data.idempotencyKey,
      itens: [{ produtoId: parsed.data.produtoId, apresentacaoId: parsed.data.apresentacaoId, quantidade: parsed.data.quantidade, geloNovo: parsed.data.geloNovo, comandaIntegralId: comandaId }],
      parcelas: [], confirmacoes: parsed.data.confirmacoes,
    });
    const extrato = await obterExtratoComanda(comandaId);
    return NextResponse.json({ ok: true, data: { consumo: resultado, extrato, total: extrato.saldoCentavos / 100 }, idempotencyKey: parsed.data.idempotencyKey }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    if (error instanceof ErroCaixaFechado) return NextResponse.json({ ok: false, code: error.code, error: error.message, idempotencyKey }, { status: 409 });
    if (error instanceof ErroVenda) return NextResponse.json({ ok: false, code: error.code, error: error.message, confirmacoes: error.confirmacoes, idempotencyKey }, { status: error.status });
    if (error instanceof ErroComanda) return NextResponse.json({ ok: false, code: error.code, error: error.message, idempotencyKey }, { status: error.status });
    if (error instanceof z.ZodError) return NextResponse.json({ ok: false, code: "VALIDACAO", error: error.errors[0].message, idempotencyKey }, { status: 400 });
    console.error("[POST /api/comandas/[id]/items]", error);
    return NextResponse.json({ ok: false, code: "INTERNO", error: "Erro ao adicionar item", idempotencyKey }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await checkAuth();
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const itemId = searchParams.get("itemId");
    const lancamentoId = searchParams.get("lancamentoId");
    const removeAll = searchParams.get("removeAll") === "true";

    if (lancamentoId) {
      if (!removeAll) return NextResponse.json({ code: "REMOCAO_INTEGRAL_OBRIGATORIA", error: "Snapshot de consumo só pode ser removido por inteiro." }, { status: 400 });
      const extrato = await removerCobranca(Number(id), Number(lancamentoId));
      return NextResponse.json({ data: { extrato, total: extrato.saldoCentavos / 100 } });
    }

    if (!itemId) {
      return NextResponse.json({ error: "itemId é obrigatório" }, { status: 400 });
    }

    return NextResponse.json({ data: await removerItemLegado(Number(id), Number(itemId), removeAll) });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    if (error instanceof ErroCaixaFechado) return NextResponse.json({ code: error.code, error: error.message }, { status: 409 });
    if (error instanceof ErroComanda) return NextResponse.json({ code: error.code, error: error.message }, { status: error.status });
    return NextResponse.json({ error: "Erro ao remover item" }, { status: 500 });
  }
}
