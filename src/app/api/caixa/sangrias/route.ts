import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { ErroCaixaFechado, obterCaixaAtual, registrarSangria } from "@/lib/services/cash-register-service";

const schema = z.object({ caixaId: z.number().int().positive().refine(Number.isSafeInteger), valorCentavos: z.number().int().positive().refine(Number.isSafeInteger), motivo: z.string().trim().min(1).max(500) });

export async function POST(request: NextRequest) {
  try {
    if (!await auth.api.getSession({ headers: await headers() })) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Dados da sangria inválidos." }, { status: 400 });
    try { await registrarSangria(parsed.data); return NextResponse.json({ data: await obterCaixaAtual() }, { status: 201 }); }
    catch (error) { return NextResponse.json({ code: error instanceof ErroCaixaFechado ? error.code : undefined, error: (error as Error).message }, { status: error instanceof ErroCaixaFechado ? 409 : 400 }); }
  } catch (error) {
    console.error("[POST /api/caixa/sangrias]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
