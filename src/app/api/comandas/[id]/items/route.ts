import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { comanda, comandaItem, produto } from "@/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { ErroVenda, finalizarConsumo } from "@/lib/services/sales-service";
import { ErroCaixaFechado } from "@/lib/services/cash-register-service";
import { ErroComanda, obterExtratoComanda, removerCobranca } from "@/lib/services/command-service";

async function checkAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
}

async function recalcularTotal(comandaId: number) {
  const total = obterExtratoComanda(comandaId).saldoCentavos / 100;

  await db
    .update(comanda)
    .set({ total })
    .where(eq(comanda.id, comandaId));

  return total;
}

const addItemSchema = z.object({
  produtoId: z.number().int().positive(),
  apresentacaoId: z.number().int().positive().optional(),
  quantidade: z.number().int().positive().default(1),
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
    const parsed = addItemSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0].message },
        { status: 400 }
      );
    }
    idempotencyKey = parsed.data.idempotencyKey;

    const cmd = obterExtratoComanda(comandaId);
    if (cmd.comanda.status !== "aberta") return NextResponse.json({ code: "COMANDA_INVALIDA", error: "Comanda não está aberta" }, { status: 409 });
    const resultado = await finalizarConsumo({
      idempotencyKey: parsed.data.idempotencyKey,
      itens: [{ produtoId: parsed.data.produtoId, apresentacaoId: parsed.data.apresentacaoId, quantidade: parsed.data.quantidade, comandaIntegralId: comandaId }],
      parcelas: [], confirmacoes: parsed.data.confirmacoes,
    });
    return NextResponse.json({ ok: true, data: { consumo: resultado, extrato: obterExtratoComanda(comandaId), total: obterExtratoComanda(comandaId).saldoCentavos / 100 }, idempotencyKey: parsed.data.idempotencyKey }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    if (error instanceof ErroCaixaFechado) return NextResponse.json({ ok: false, code: error.code, error: error.message, idempotencyKey }, { status: 409 });
    if (error instanceof ErroVenda) return NextResponse.json({ ok: false, code: error.code, error: error.message, confirmacoes: error.confirmacoes, idempotencyKey }, { status: error.status });
    if (error instanceof ErroComanda) return NextResponse.json({ ok: false, code: error.code, error: error.message, idempotencyKey }, { status: error.status });
    if (error instanceof z.ZodError) return NextResponse.json({ ok: false, code: "VALIDACAO", error: error.errors[0].message }, { status: 400 });
    console.error("[POST /api/comandas/[id]/items]", error);
    return NextResponse.json({ error: "Erro ao adicionar item" }, { status: 500 });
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
      const extrato = removerCobranca(Number(id), Number(lancamentoId));
      return NextResponse.json({ data: { extrato, total: extrato.saldoCentavos / 100 } });
    }

    if (!itemId) {
      return NextResponse.json({ error: "itemId é obrigatório" }, { status: 400 });
    }

    const [existingItem] = await db
      .select()
      .from(comandaItem)
      .where(eq(comandaItem.id, Number(itemId)))
      .limit(1);

    if (!existingItem) {
      return NextResponse.json({ error: "Item não encontrado" }, { status: 404 });
    }
    if (existingItem.comandaId !== Number(id)) return NextResponse.json({ error: "Item não pertence à comanda" }, { status: 404 });

    if (!removeAll && existingItem.quantidade > 1) {
      // Decrease quantity by 1
      const [updated] = await db
        .update(comandaItem)
        .set({
          quantidade: existingItem.quantidade - 1,
          subtotal: existingItem.precoUnitario * (existingItem.quantidade - 1),
        })
        .where(eq(comandaItem.id, Number(itemId)))
        .returning();

      const total = await recalcularTotal(Number(id));
      return NextResponse.json({ data: { item: updated, total } });
    } else {
      // Remove item entirely
      await db.delete(comandaItem).where(eq(comandaItem.id, Number(itemId)));
      const total = await recalcularTotal(Number(id));
      return NextResponse.json({ data: { item: null, total } });
    }
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    if (error instanceof ErroComanda) return NextResponse.json({ code: error.code, error: error.message }, { status: error.status });
    return NextResponse.json({ error: "Erro ao remover item" }, { status: 500 });
  }
}
