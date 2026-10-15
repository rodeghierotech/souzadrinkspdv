import { NextRequest, NextResponse } from "next/server";
import { obterDbPostgres } from "@/db/postgres";
import { promocao, promocaoProduto, produto } from "@/db/schema.postgres";
import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { isPromocaoValida } from "@/lib/services/promotion-service";
import type { PromocaoAtiva } from "@/lib/services/promotion-service";

async function checkAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
}

const promocaoSchema = z.object({
  nome: z.string().min(2, "Nome deve ter ao menos 2 caracteres"),
  tipo: z.enum(["valor", "percentual"]),
  valor: z.number().positive("Valor deve ser positivo"),
  dataInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (YYYY-MM-DD)"),
  dataFim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (YYYY-MM-DD)"),
  horaInicio: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  horaFim: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  ativo: z.boolean().default(true),
  produtoIds: z.array(z.number().int().positive()).min(1, "Selecione ao menos 1 produto"),
});

// ─── GET — lista todas as promoções (com produtos vinculados) ─────────────────
export async function GET(request: NextRequest) {
  try {
    await checkAuth();
    const db = obterDbPostgres();
    const { searchParams } = new URL(request.url);
    const apenasAtivas = searchParams.get("ativas") === "true";

    const promocoes = await db.select().from(promocao).orderBy(promocao.createdAt);

    // Buscar produtos de cada promoção
    const resultado = await Promise.all(
      promocoes.map(async (p) => {
        const vinculados = await db
          .select({ produtoId: promocaoProduto.produtoId })
          .from(promocaoProduto)
          .where(eq(promocaoProduto.promocaoId, p.id));

        const produtoIds = vinculados.map((v) => v.produtoId);

        // Buscar dados dos produtos
        const produtosVinculados = await Promise.all(
          produtoIds.map(async (pid) => {
            const [prod] = await db.select().from(produto).where(eq(produto.id, pid)).limit(1);
            return prod ?? null;
          })
        ).then((ps) => ps.filter(Boolean));

        return { ...p, produtoIds, produtos: produtosVinculados };
      })
    );

    // Filtrar apenas as válidas agora, se solicitado
    if (apenasAtivas) {
      const agora = new Date();
      const ativas = resultado.filter((p) =>
        p.ativo && isPromocaoValida({ ...p, horaInicio: p.horaInicio ?? null, horaFim: p.horaFim ?? null }, agora)
      );
      return NextResponse.json({ data: ativas });
    }

    return NextResponse.json({ data: resultado });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    console.error("[GET /api/promocoes]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

// ─── POST — criar nova promoção ───────────────────────────────────────────────
export async function POST(request: NextRequest) {
  try {
    await checkAuth();
    const db = obterDbPostgres();
    const body = await request.json();
    const parsed = promocaoSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0].message },
        { status: 400 }
      );
    }

    const { produtoIds, ...dadosPromocao } = parsed.data;

    if (dadosPromocao.tipo === "percentual" && dadosPromocao.valor > 100) {
      return NextResponse.json({ error: "Percentual não pode exceder 100%" }, { status: 400 });
    }

    if (dadosPromocao.dataInicio > dadosPromocao.dataFim) {
      return NextResponse.json({ error: "Data início não pode ser após data fim" }, { status: 400 });
    }

    if (dadosPromocao.horaInicio && dadosPromocao.horaFim &&
        dadosPromocao.horaInicio >= dadosPromocao.horaFim) {
      return NextResponse.json({ error: "Hora início deve ser antes da hora fim" }, { status: 400 });
    }

    const [nova] = await db
      .insert(promocao)
      .values({
        nome: dadosPromocao.nome,
        tipo: dadosPromocao.tipo,
        valor: dadosPromocao.valor,
        dataInicio: dadosPromocao.dataInicio,
        dataFim: dadosPromocao.dataFim,
        horaInicio: dadosPromocao.horaInicio ?? null,
        horaFim: dadosPromocao.horaFim ?? null,
        ativo: dadosPromocao.ativo,
      })
      .returning();

    // Vincular produtos
    if (produtoIds.length > 0) {
      await db.insert(promocaoProduto).values(
        produtoIds.map((pid) => ({ promocaoId: nova.id, produtoId: pid }))
      );
    }

    return NextResponse.json({ data: { ...nova, produtoIds } }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    console.error("[POST /api/promocoes]", error);
    return NextResponse.json({ error: "Erro ao criar promoção" }, { status: 500 });
  }
}
