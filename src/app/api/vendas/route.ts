import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { venda, vendaItem } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { ZodError } from "zod";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { adaptarVendaLegada, ErroVenda, finalizarConsumo, type FinalizarConsumoInput } from "@/lib/services/sales-service";
import { ErroCaixaFechado } from "@/lib/services/cash-register-service";

async function checkAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
  return session;
}

export async function GET(request: NextRequest) {
  try {
    await checkAuth();
    const { searchParams } = new URL(request.url);
    const limit = Math.min(Number(searchParams.get("limit") || "50"), 100);

    // ✅ Otimizado: 1 query com JOINs em vez de N+1
    const rows = await db
      .select({
        venda: venda,
        item: vendaItem,
      })
      .from(venda)
      .leftJoin(vendaItem, eq(vendaItem.vendaId, venda.id))
      .orderBy(desc(venda.createdAt))
      .limit(limit * 10); // fetch mais pra agrupar

    // Reagrupar resultado no servidor
    const vendasMap = new Map<number, any>();
    rows.forEach((row) => {
      if (!vendasMap.has(row.venda.id)) {
        vendasMap.set(row.venda.id, { ...row.venda, itens: [] });
      }
      if (row.item) {
        vendasMap.get(row.venda.id)!.itens.push(row.item);
      }
    });

    const vendasComItens = Array.from(vendasMap.values()).slice(0, limit);

    return NextResponse.json({ data: vendasComItens });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validação", details: error.errors },
        { status: 400 }
      );
    }
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    console.error("[GET /api/vendas]", {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  let idempotencyKey: string | undefined;
  try {
    await checkAuth();
    const body = await request.json();
    const legado = body && typeof body === "object" && "formaPagamento" in body;
    // Clientes antigos não mandam chave; a resposta/409 devolve a gerada para retry.
    idempotencyKey = body?.idempotencyKey ?? request.headers.get("Idempotency-Key") ?? (legado ? randomUUID() : undefined);
    const input = legado
      ? adaptarVendaLegada(body, idempotencyKey!)
      : { ...body, idempotencyKey } as FinalizarConsumoInput;
    const resultado = await finalizarConsumo(input);
    return NextResponse.json({ ok: true, data: resultado, idempotencyKey }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    if (error instanceof ErroCaixaFechado) return NextResponse.json({ ok: false, code: error.code, error: error.message, idempotencyKey }, { status: 409 });
    if (error instanceof ErroVenda) return NextResponse.json({ ok: false, code: error.code, error: error.message, confirmacoes: error.confirmacoes, cotacao: error.cotacao, idempotencyKey }, { status: error.status });
    if (error instanceof ZodError) return NextResponse.json({ ok: false, code: "VALIDACAO", error: error.errors[0].message, details: error.errors, idempotencyKey }, { status: 400 });
    if (error instanceof RangeError || error instanceof SyntaxError) return NextResponse.json({ ok: false, code: "VALIDACAO", error: error.message, idempotencyKey }, { status: 400 });
    console.error("[POST /api/vendas]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Erro ao registrar venda", idempotencyKey },
      { status: 500 }
    );
  }
}
