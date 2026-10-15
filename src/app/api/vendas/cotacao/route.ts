import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { cotarConsumo, ErroVenda } from "@/lib/services/sales-service";
import { ZodError } from "zod";

export async function POST(request: NextRequest) {
  try {
    if (!await auth.api.getSession({ headers: await headers() })) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    return NextResponse.json({ data: await cotarConsumo(await request.json()) });
  } catch (error) {
    if (error instanceof ErroVenda) return NextResponse.json({ code: error.code, error: error.message }, { status: error.status });
    if (error instanceof ZodError || error instanceof RangeError || error instanceof SyntaxError) return NextResponse.json({ code: "VALIDACAO", error: error instanceof ZodError ? error.errors[0].message : error.message }, { status: 400 });
    console.error("[POST /api/vendas/cotacao]", error);
    return NextResponse.json({ error: "Erro ao calcular cotação" }, { status: 500 });
  }
}
