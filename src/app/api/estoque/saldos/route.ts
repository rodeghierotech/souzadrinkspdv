import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { eq, inArray } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { obterDbPostgres } from "@/db/postgres";
import { produto } from "@/db/schema.postgres";
import { obterSaldos } from "@/lib/services/inventory-service";
import { obterStatusEstoque } from "@/lib/domain/stock-status";

export async function GET(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const idsParam = new URL(request.url).searchParams.get("produtoIds");
    const ids = idsParam ? idsParam.split(",").map(Number) : null;
    if (ids && ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) return NextResponse.json({ error: "IDs de produto inválidos" }, { status: 400 });
    const banco = obterDbPostgres();
    const produtos = ids ? (ids.length ? await banco.select().from(produto).where(inArray(produto.id, ids)) : []) : await banco.select().from(produto).where(eq(produto.ativo, true));
    const controlados = produtos.filter((p) => p.tipoEstoque === "unidade" || p.tipoEstoque === "liquido");
    const saldos = await obterSaldos(controlados.map((p) => p.id));
    return NextResponse.json({ data: controlados.map((p) => ({ ...p, ...saldos[p.id], statusEstoque: obterStatusEstoque(p, saldos[p.id]) })) });
  } catch (error) {
    console.error("[GET /api/estoque/saldos]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
