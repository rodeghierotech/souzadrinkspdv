import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { atualizarDespesa, excluirDespesa } from "@/lib/services/finance-service";
import { despesaSchema } from "../schema";

type Contexto = { params: Promise<{ id: string }> };
function respostaErro(error: unknown) { const message = (error as Error).message; return NextResponse.json({ error: message }, { status: /não encontrada/i.test(message) ? 404 : 400 }); }

export async function PUT(request: NextRequest, context: Contexto) {
  try {
    if (!await auth.api.getSession({ headers: await headers() })) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const id = Number((await context.params).id);
    const parsed = despesaSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Dados da despesa inválidos." }, { status: 400 });
    try { return NextResponse.json({ data: await atualizarDespesa(id, parsed.data) }); } catch (error) { return respostaErro(error); }
  } catch (error) { console.error("[PUT /api/despesas/:id]", error); return NextResponse.json({ error: "Erro interno" }, { status: 500 }); }
}

export async function DELETE(_request: NextRequest, context: Contexto) {
  try {
    if (!await auth.api.getSession({ headers: await headers() })) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    try { return NextResponse.json({ data: await excluirDespesa(Number((await context.params).id)) }); } catch (error) { return respostaErro(error); }
  } catch (error) { console.error("[DELETE /api/despesas/:id]", error); return NextResponse.json({ error: "Erro interno" }, { status: 500 }); }
}
