import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { eq, inArray } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { produto } from "@/db/schema";
import { obterSaldos } from "@/lib/services/inventory-service";

export async function GET(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const idsParam = new URL(request.url).searchParams.get("produtoIds");
    const ids = idsParam ? idsParam.split(",").map(Number) : null;
    if (ids && ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) return NextResponse.json({ error: "IDs de produto inválidos" }, { status: 400 });
    const produtos = ids ? (ids.length ? await db.select().from(produto).where(inArray(produto.id, ids)) : []) : await db.select().from(produto).where(eq(produto.ativo, true));
    const controlados = produtos.filter((p) => p.tipoEstoque === "unidade" || p.tipoEstoque === "liquido");
    const saldos = obterSaldos(controlados.map((p) => p.id));
    return NextResponse.json({ data: controlados.map((p) => ({ ...p, ...saldos[p.id] })) });
  } catch (error) {
    console.error("[GET /api/estoque/saldos]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
