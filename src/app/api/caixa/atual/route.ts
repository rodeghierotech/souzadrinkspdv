import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { obterCaixaAtual } from "@/lib/services/cash-register-service";

export async function GET() {
  try {
    if (!await auth.api.getSession({ headers: await headers() })) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    return NextResponse.json({ data: await obterCaixaAtual() });
  } catch (error) {
    console.error("[GET /api/caixa/atual]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
