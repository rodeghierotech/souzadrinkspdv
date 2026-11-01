import { NextRequest, NextResponse } from "next/server";
import { obterDbPostgres } from "@/db/postgres";
import { produto, produtoApresentacao, tiposEstoque, unidadesApresentacao } from "@/db/schema.postgres";
import { eq, ilike, and, desc, or, inArray } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { validarCadastroEstoque } from "@/lib/services/catalog-validation";
import { estoqueMinimoSchema } from "@/lib/domain/stock-status";

const produtoSchema = z.object({
  nome: z.string().min(2, "Nome deve ter ao menos 2 caracteres"),
  preco: z.number().positive("Preço deve ser positivo"),
  custoCentavos: z.number().int().safe().nonnegative("Preço de custo inválido").nullable().optional(),
  codigoBarras: z.string().optional().nullable(),
  categoria: z.enum(["cerveja", "copao", "combo", "bebida", "outro"]),
  marca: z.string().optional().nullable(),
  tipoEstoque: z.enum(tiposEstoque).default("sem_controle"),
  conteudoEmbalagemMl: z.number().int().positive().optional().nullable(),
  volumeDoseMl: z.number().int().positive().optional().nullable(),
  estoqueMinimo: estoqueMinimoSchema.default(0),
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
      const found = await obterDbPostgres()
        .select()
        .from(produto)
        .where(eq(produto.codigoBarras, barcode))
        .limit(1);
      if (!found[0]) return NextResponse.json({ data: null });
      const apresentacoes = await obterDbPostgres().select().from(produtoApresentacao).where(eq(produtoApresentacao.produtoId, found[0].id));
      return NextResponse.json({ data: { ...found[0], apresentacoes } });
    }

    if (search) {
      conditions.push(
        or(
          ilike(produto.nome, `%${search}%`),
          ilike(produto.codigoBarras, `%${search}%`)
        )!
      );
    }

    if (categoria && categoria !== "todos") {
      conditions.push(eq(produto.categoria, categoria as any));
    }

    const banco = obterDbPostgres();
    const produtos = await banco
      .select()
      .from(produto)
      .where(and(...conditions))
      .orderBy(desc(produto.createdAt));

    const apresentacoes = produtos.length ? await banco.select().from(produtoApresentacao).where(inArray(produtoApresentacao.produtoId, produtos.map((p) => p.id))) : [];
    const apresentacoesPorProduto = new Map<number, typeof apresentacoes>();
    for (const apresentacao of apresentacoes) {
      apresentacoesPorProduto.set(apresentacao.produtoId, [...(apresentacoesPorProduto.get(apresentacao.produtoId) ?? []), apresentacao]);
    }
    return NextResponse.json({ data: produtos.map((p) => ({ ...p, apresentacoes: apresentacoesPorProduto.get(p.id) ?? [] })) });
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

    const { nome, preco, custoCentavos, codigoBarras, categoria, marca, tipoEstoque, conteudoEmbalagemMl, volumeDoseMl, estoqueMinimo, apresentacoes = [] } = parsed.data;
    if (categoria === "copao" && (tipoEstoque !== "preparado" || apresentacoes.length > 0)) {
      return NextResponse.json({ error: "Copão deve ser cadastrado como receita pronta, sem formas de venda." }, { status: 400 });
    }
    try {
      validarCadastroEstoque({ tipoEstoque, conteudoEmbalagemMl: conteudoEmbalagemMl ?? null, volumeDoseMl: volumeDoseMl ?? null, apresentacoes });
    } catch (error) {
      return NextResponse.json({ error: (error as Error).message }, { status: 400 });
    }
    const novo = await obterDbPostgres().transaction(async (tx) => {
      const [criado] = await tx.insert(produto).values({ nome, preco, custoCentavos: custoCentavos ?? null, codigoBarras: codigoBarras || null, categoria, marca: marca?.trim() || null, tipoEstoque, conteudoEmbalagemMl: conteudoEmbalagemMl ?? null, volumeDoseMl: volumeDoseMl ?? null, estoqueMinimo, ativo: true }).returning();
      const registros = apresentacoes.length ? await tx.insert(produtoApresentacao).values(apresentacoes.map((a) => ({ produtoId: criado.id, nome: a.nome, unidade: a.unidade, tipoSaldo: ["ml", "litro", "dose"].includes(a.unidade) ? "volume_aberto_ml" as const : "unidades_fechadas" as const, fatorBase: a.fatorBase, precoCentavos: a.precoCentavos ?? null, ativo: a.ativo }))).returning() : [];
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
