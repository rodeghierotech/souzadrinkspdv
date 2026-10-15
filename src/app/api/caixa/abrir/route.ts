import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { abrirCaixa, ErroCaixaFechado, obterCaixaAtual } from "@/lib/services/cash-register-service";

const schema = z.object({ fundoInicialCentavos: z.number().int().nonnegative().refine(Number.isSafeInteger) });

export async function POST(request: NextRequest) {
  try {
    if (!await auth.api.getSession({ headers: await headers() })) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Fundo inicial deve ser centavos inteiros não negativos." }, { status: 400 });
    try { await abrirCaixa(parsed.data.fundoInicialCentavos); return NextResponse.json({ data: await obterCaixaAtual() }, { status: 201 }); }
    catch (error) {
      const message = (error as Error).message;
      return NextResponse.json({ code: error instanceof ErroCaixaFechado ? error.code : undefined, error: message }, { status: error instanceof ErroCaixaFechado || /já existe/i.test(message) ? 409 : 400 });
    }
  } catch (error) {
    console.error("[POST /api/caixa/abrir]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
