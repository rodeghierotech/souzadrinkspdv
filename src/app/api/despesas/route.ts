import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { criarDespesa, listarDespesas } from "@/lib/services/finance-service";
import { dataOperacional } from "@/lib/domain/business-date";
import { despesaSchema } from "./schema";

export async function GET(request: NextRequest) {
  try {
    if (!await auth.api.getSession({ headers: await headers() })) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const mes = new URL(request.url).searchParams.get("mes") ?? dataOperacional(new Date()).slice(0, 7);
    try { return NextResponse.json({ data: await listarDespesas(mes) }); }
    catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
  } catch (error) {
    console.error("[GET /api/despesas]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!await auth.api.getSession({ headers: await headers() })) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const parsed = despesaSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Dados da despesa inválidos." }, { status: 400 });
    try { return NextResponse.json({ data: await criarDespesa(parsed.data) }, { status: 201 }); }
    catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
  } catch (error) {
    console.error("[POST /api/despesas]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
