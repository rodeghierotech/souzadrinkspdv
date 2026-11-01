import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { obterDbPostgres } from "@/db/postgres";
import { movimentoEstoque } from "@/db/schema.postgres";

export async function GET(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const params = new URL(request.url).searchParams;
    const produtoId = params.get("produtoId") ? Number(params.get("produtoId")) : null;
    const limiteInformado = params.get("limit");
    const limite = limiteInformado == null ? 200 : Number(limiteInformado);
    if (produtoId !== null && (!Number.isSafeInteger(produtoId) || produtoId <= 0)) return NextResponse.json({ error: "Produto inválido" }, { status: 400 });
    if (!Number.isSafeInteger(limite) || limite < 1 || limite > 500) return NextResponse.json({ error: "Limite inválido" }, { status: 400 });
    const inicio = params.get("inicio");
    const fim = params.get("fim");
    if ([inicio, fim].some((d) => d && !/^\d{4}-\d{2}-\d{2}$/.test(d))) return NextResponse.json({ error: "Data inválida" }, { status: 400 });
    if (inicio && fim && inicio > fim) return NextResponse.json({ error: "Período inválido" }, { status: 400 });
    const movimentos = await obterDbPostgres().select().from(movimentoEstoque).where(and(
      produtoId ? eq(movimentoEstoque.produtoId, produtoId) : undefined,
      inicio ? gte(movimentoEstoque.createdAt, new Date(`${inicio}T00:00:00`)) : undefined,
      fim ? lte(movimentoEstoque.createdAt, new Date(`${fim}T23:59:59.999`)) : undefined,
    )).orderBy(desc(movimentoEstoque.createdAt), desc(movimentoEstoque.id)).limit(limite);
    return NextResponse.json({ data: movimentos });
  } catch (error) {
    console.error("[GET /api/estoque/movimentos]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
