import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { obterDbPostgres } from "@/db/postgres";
import { fichaTecnicaItem, produto } from "@/db/schema.postgres";
import { ErroProdutoFichaNaoEncontrado, salvarFichaTecnica } from "@/lib/services/technical-sheet-service";

const schema = z.object({ itens: z.array(z.object({ ingredienteId: z.number().int().positive(), quantidadeMl: z.number().int().positive().nullable().optional(), quantidadeUnidades: z.number().int().positive().nullable().optional() })) });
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
    const banco = obterDbPostgres();
    const [item] = await banco.select().from(produto).where(eq(produto.id, produtoId)).limit(1);
    if (!item) return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });
    const itens = await banco.select().from(fichaTecnicaItem).where(eq(fichaTecnicaItem.produtoPreparadoId, produtoId));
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
    let itens;
    try { itens = await obterDbPostgres().transaction((tx) => salvarFichaTecnica(produtoId, parsed.data.itens, tx)); }
    catch (error) {
      if (error instanceof ErroProdutoFichaNaoEncontrado) return NextResponse.json({ error: error.message }, { status: 404 });
      return NextResponse.json({ error: (error as Error).message }, { status: 400 });
    }
    return NextResponse.json({ data: itens });
  } catch (error) { return erro(error); }
}

export const POST = PUT;

export async function DELETE(request: NextRequest, context: Contexto) {
  return PUT(new NextRequest(request.url, { method: "PUT", headers: request.headers, body: JSON.stringify({ itens: [] }) }), context);
}
