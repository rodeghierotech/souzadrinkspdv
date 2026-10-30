import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { cancelarConsumo, ErroVenda } from "@/lib/services/sales-service";
import { ErroCaixaFechado } from "@/lib/services/cash-register-service";

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!await auth.api.getSession({ headers: await headers() })) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const id = Number((await params).id);
    const venda = await cancelarConsumo(id);
    return NextResponse.json({ data: venda });
  } catch (error) {
    if (error instanceof ErroCaixaFechado) return NextResponse.json({ code: error.code, error: error.message }, { status: 409 });
    if (error instanceof ErroVenda) return NextResponse.json({ code: error.code, error: error.message }, { status: error.status });
    if (error instanceof RangeError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("[POST /api/vendas/:id/cancelar]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
