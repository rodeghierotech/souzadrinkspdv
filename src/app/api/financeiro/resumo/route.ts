import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { obterResumoMensal } from "@/lib/services/finance-service";
import { dataOperacional } from "@/lib/domain/business-date";

export async function GET(request: NextRequest) {
  try {
    if (!await auth.api.getSession({ headers: await headers() })) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const mes = new URL(request.url).searchParams.get("mes") ?? dataOperacional(new Date()).slice(0, 7);
    try { return NextResponse.json({ data: await obterResumoMensal(mes) }); }
    catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
  } catch (error) {
    console.error("[GET /api/financeiro/resumo]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
