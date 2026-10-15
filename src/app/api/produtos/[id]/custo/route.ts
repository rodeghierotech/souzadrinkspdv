import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { obterDbPostgres } from "@/db/postgres";
import { produto } from "@/db/schema.postgres";
import { calcularCustoReceita } from "@/lib/services/recipe-cost-service";

type Contexto = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Contexto) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const produtoId = Number((await params).id);
    if (!Number.isSafeInteger(produtoId) || produtoId <= 0) return NextResponse.json({ error: "Produto inválido" }, { status: 400 });
    const banco = obterDbPostgres();
    const [item] = await banco.select({ tipoEstoque: produto.tipoEstoque }).from(produto).where(eq(produto.id, produtoId)).limit(1);
    if (!item) return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });
    if (item.tipoEstoque !== "preparado") return NextResponse.json({ error: "Custo calculado apenas para receitas prontas" }, { status: 400 });
    return NextResponse.json({ data: await calcularCustoReceita(produtoId, banco) });
  } catch (error) {
    console.error("[GET /api/produtos/[id]/custo]", error);
    return NextResponse.json({ error: "Erro ao calcular custo da receita" }, { status: 500 });
  }
}
