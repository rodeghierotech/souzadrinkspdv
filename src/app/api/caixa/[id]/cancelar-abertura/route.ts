import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { cancelarAberturaCaixa, ErroCaixaFechado } from "@/lib/services/cash-register-service";

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!await auth.api.getSession({ headers: await headers() })) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const caixa = await cancelarAberturaCaixa(Number((await params).id));
    return NextResponse.json({ data: caixa });
  } catch (error) {
    if (error instanceof ErroCaixaFechado) return NextResponse.json({ code: error.code, error: error.message }, { status: 409 });
    if (error instanceof RangeError) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível cancelar a abertura." }, { status: 409 });
  }
}
