import { NextRequest, NextResponse } from "next/server";
import { obterDbPostgres } from "@/db/postgres";
import { promocao, promocaoProduto } from "@/db/schema.postgres";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

async function checkAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
}

const updateSchema = z.object({
  nome: z.string().min(2).optional(),
  tipo: z.enum(["valor", "percentual"]).optional(),
  valor: z.number().positive().optional(),
  dataInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dataFim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  horaInicio: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  horaFim: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  ativo: z.boolean().optional(),
  produtoIds: z.array(z.number().int().positive()).optional(),
});

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await checkAuth();
    const db = obterDbPostgres();
    const { id } = await params;
    const pid = Number(id);
    const body = await request.json();
    const parsed = updateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0].message }, { status: 400 });
    }

    const { produtoIds, ...campos } = parsed.data;

    // Atualizar campos da promoção
    const [updated] = await db
      .update(promocao)
      .set(campos)
      .where(eq(promocao.id, pid))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Promoção não encontrada" }, { status: 404 });
    }

    // Re-vincular produtos se fornecidos
    if (produtoIds !== undefined) {
      await db.delete(promocaoProduto).where(eq(promocaoProduto.promocaoId, pid));
      if (produtoIds.length > 0) {
        await db.insert(promocaoProduto).values(
          produtoIds.map((p) => ({ promocaoId: pid, produtoId: p }))
        );
      }
    }

    const vinculados = await db
      .select({ produtoId: promocaoProduto.produtoId })
      .from(promocaoProduto)
      .where(eq(promocaoProduto.promocaoId, pid));

    return NextResponse.json({ data: { ...updated, produtoIds: vinculados.map((v) => v.produtoId) } });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    return NextResponse.json({ error: "Erro ao atualizar promoção" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await checkAuth();
    const db = obterDbPostgres();
    const { id } = await params;
    const [deleted] = await db
      .delete(promocao)
      .where(eq(promocao.id, Number(id)))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Promoção não encontrada" }, { status: 404 });
    }

    return NextResponse.json({ data: deleted });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    return NextResponse.json({ error: "Erro ao deletar" }, { status: 500 });
  }
}
