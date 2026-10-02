import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { fecharCaixa, ErroCaixaFechado } from "@/lib/services/cash-register-service";

const schema = z.object({ caixaId: z.number().int().positive().refine(Number.isSafeInteger), valorContadoCentavos: z.number().int().nonnegative().refine(Number.isSafeInteger), observacao: z.string().max(1000).optional() });

export async function POST(request: NextRequest) {
  try {
    if (!await auth.api.getSession({ headers: await headers() })) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Dados de fechamento inválidos." }, { status: 400 });
    try { return NextResponse.json({ data: fecharCaixa(parsed.data.caixaId, parsed.data.valorContadoCentavos, parsed.data.observacao) }); }
    catch (error) { return NextResponse.json({ code: error instanceof ErroCaixaFechado ? error.code : undefined, error: (error as Error).message }, { status: error instanceof ErroCaixaFechado ? 409 : 400 }); }
  } catch (error) {
    console.error("[POST /api/caixa/fechar]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
