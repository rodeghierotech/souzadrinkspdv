import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { produto, produtoApresentacao, tiposEstoque, unidadesApresentacao } from "@/db/schema";
import { eq, like, and, desc, or, inArray } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { validarCadastroEstoque } from "@/lib/services/catalog-validation";

const produtoSchema = z.object({
  nome: z.string().min(2, "Nome deve ter ao menos 2 caracteres"),
  preco: z.number().positive("Preço deve ser positivo"),
  codigoBarras: z.string().optional().nullable(),
  categoria: z.enum(["cerveja", "copao", "combo", "bebida", "outro"]),
  marca: z.string().optional().nullable(),
  tipoEstoque: z.enum(tiposEstoque).default("sem_controle"),
  conteudoEmbalagemMl: z.number().int().positive().optional().nullable(),
  volumeDoseMl: z.number().int().positive().optional().nullable(),
  apresentacoes: z.array(z.object({
    nome: z.string().trim().min(1),
    unidade: z.enum(unidadesApresentacao),
    fatorBase: z.number().int().positive(),
    precoCentavos: z.number().int().safe().positive().nullable().optional(),
    ativo: z.boolean().default(true),
  })).optional(),
});

async function checkAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
  return session;
}

export async function GET(request: NextRequest) {
  try {
    await checkAuth();

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search");
    const categoria = searchParams.get("categoria");
    const barcode = searchParams.get("barcode");
    const ativo = searchParams.get("ativo") !== "false";

    const conditions = [eq(produto.ativo, ativo)];

    if (barcode) {
      const found = await db
        .select()
        .from(produto)
        .where(eq(produto.codigoBarras, barcode))
        .limit(1);
      if (!found[0]) return NextResponse.json({ data: null });
      const apresentacoes = await db.select().from(produtoApresentacao).where(eq(produtoApresentacao.produtoId, found[0].id));
      return NextResponse.json({ data: { ...found[0], apresentacoes } });
    }

    if (search) {
      conditions.push(
        or(
          like(produto.nome, `%${search}%`),
          like(produto.codigoBarras, `%${search}%`)
        )!
      );
    }

    if (categoria && categoria !== "todos") {
      conditions.push(eq(produto.categoria, categoria as any));
    }

    const produtos = await db
      .select()
      .from(produto)
      .where(and(...conditions))
      .orderBy(desc(produto.createdAt));

    const apresentacoes = produtos.length ? await db.select().from(produtoApresentacao).where(inArray(produtoApresentacao.produtoId, produtos.map((p) => p.id))) : [];
    return NextResponse.json({ data: produtos.map((p) => ({ ...p, apresentacoes: apresentacoes.filter((a) => a.produtoId === p.id) })) });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    console.error("[GET /api/produtos]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await checkAuth();

    const body = await request.json();
    const parsed = produtoSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0].message },
        { status: 400 }
      );
    }

    const { nome, preco, codigoBarras, categoria, marca, tipoEstoque, conteudoEmbalagemMl, volumeDoseMl, apresentacoes = [] } = parsed.data;
    try {
      validarCadastroEstoque({ tipoEstoque, conteudoEmbalagemMl: conteudoEmbalagemMl ?? null, volumeDoseMl: volumeDoseMl ?? null, apresentacoes });
    } catch (error) {
      return NextResponse.json({ error: (error as Error).message }, { status: 400 });
    }
    const novo = db.transaction((tx) => {
      const [criado] = tx.insert(produto).values({ nome, preco, codigoBarras: codigoBarras || null, categoria, marca: marca?.trim() || null, tipoEstoque, conteudoEmbalagemMl: conteudoEmbalagemMl ?? null, volumeDoseMl: volumeDoseMl ?? null, ativo: true }).returning().all();
      const registros = apresentacoes.length ? tx.insert(produtoApresentacao).values(apresentacoes.map((a) => ({ produtoId: criado.id, nome: a.nome, unidade: a.unidade, tipoSaldo: ["ml", "litro", "dose"].includes(a.unidade) ? "volume_aberto_ml" as const : "unidades_fechadas" as const, fatorBase: a.fatorBase, precoCentavos: a.precoCentavos ?? null, ativo: a.ativo }))).returning().all() : [];
      return { ...criado, apresentacoes: registros };
    });
    return NextResponse.json({ data: novo }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    console.error("[POST /api/produtos]", error);
    return NextResponse.json({ error: "Erro ao criar produto" }, { status: 500 });
  }
}
