import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { fichaTecnicaItem, produto } from "@/db/schema";
import { validarFichaTecnica } from "@/lib/services/catalog-validation";

const schema = z.object({ itens: z.array(z.object({ ingredienteId: z.number().int().positive(), quantidadeMl: z.number().int().positive() })) });
type Contexto = { params: Promise<{ id: string }> };

async function checkAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
}
function erro(error: unknown) {
  if (error instanceof Error && error.message === "Unauthorized") return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  console.error("[/api/produtos/[id]/ficha]", error);
  return NextResponse.json({ error: "Erro interno" }, { status: 500 });
}

export async function GET(_request: NextRequest, { params }: Contexto) {
  try {
    await checkAuth();
    const produtoId = Number((await params).id);
    if (!Number.isSafeInteger(produtoId) || produtoId <= 0) return NextResponse.json({ error: "Produto inválido" }, { status: 400 });
    const [item] = await db.select().from(produto).where(eq(produto.id, produtoId)).limit(1);
    if (!item) return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });
    const itens = await db.select().from(fichaTecnicaItem).where(eq(fichaTecnicaItem.produtoPreparadoId, produtoId));
    return NextResponse.json({ data: itens });
  } catch (error) { return erro(error); }
}

export async function PUT(request: NextRequest, { params }: Contexto) {
  try {
    await checkAuth();
    const produtoId = Number((await params).id);
    if (!Number.isSafeInteger(produtoId) || produtoId <= 0) return NextResponse.json({ error: "Produto inválido" }, { status: 400 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0].message }, { status: 400 });
    const ids = [...new Set([produtoId, ...parsed.data.itens.map((i) => i.ingredienteId)])];
    const produtos = await db.select({ id: produto.id, tipoEstoque: produto.tipoEstoque }).from(produto).where(inArray(produto.id, ids));
    if (!produtos.some((p) => p.id === produtoId)) return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });
    try { validarFichaTecnica(produtoId, parsed.data.itens, new Map(produtos.map((p) => [p.id, p.tipoEstoque]))); }
    catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
    const itens = db.transaction((tx) => {
      tx.delete(fichaTecnicaItem).where(eq(fichaTecnicaItem.produtoPreparadoId, produtoId)).run();
      if (!parsed.data.itens.length) return [];
      return tx.insert(fichaTecnicaItem).values(parsed.data.itens.map((item) => ({ produtoPreparadoId: produtoId, ...item }))).returning().all();
    });
    return NextResponse.json({ data: itens });
  } catch (error) { return erro(error); }
}

export const POST = PUT;

export async function DELETE(request: NextRequest, context: Contexto) {
  return PUT(new NextRequest(request.url, { method: "PUT", headers: request.headers, body: JSON.stringify({ itens: [] }) }), context);
}
