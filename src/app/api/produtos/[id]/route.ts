import { NextRequest, NextResponse } from "next/server";
import { obterDbPostgres } from "@/db/postgres";
import { produto, produtoApresentacao, tiposEstoque, unidadesApresentacao } from "@/db/schema.postgres";
import { eq, and, notInArray } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { validarCadastroEstoque } from "@/lib/services/catalog-validation";
import { ErroIntegridadeFicha, validarMudancaTipoEstoque } from "@/lib/services/product-stock-integrity";
import { estoqueMinimoSchema } from "@/lib/domain/stock-status";

const produtoUpdateSchema = z.object({
  nome: z.string().min(2).optional(),
  preco: z.number().positive().optional(),
  custoCentavos: z.number().int().safe().nonnegative("Preço de custo inválido").nullable().optional(),
  codigoBarras: z.string().optional().nullable(),
  categoria: z.enum(["cerveja", "copao", "combo", "bebida", "outro"]).optional(),
  ativo: z.boolean().optional(),
  marca: z.string().optional().nullable(),
  tipoEstoque: z.enum(tiposEstoque).optional(),
  conteudoEmbalagemMl: z.number().int().positive().optional().nullable(),
  volumeDoseMl: z.number().int().positive().optional().nullable(),
  estoqueMinimo: estoqueMinimoSchema.optional(),
  apresentacoes: z.array(z.object({
    id: z.number().int().positive().optional(),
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

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await checkAuth();
    const { id } = await params;
    const banco = obterDbPostgres();
    const found = await banco
      .select()
      .from(produto)
      .where(eq(produto.id, Number(id)))
      .limit(1);

    if (!found[0]) {
      return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });
    }

    const apresentacoes = await banco.select().from(produtoApresentacao).where(eq(produtoApresentacao.produtoId, found[0].id));
    return NextResponse.json({ data: { ...found[0], apresentacoes } });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await checkAuth();
    const { id } = await params;
    const body = await request.json();
    const parsed = produtoUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0].message },
        { status: 400 }
      );
    }

    const produtoId = Number(id);
    const banco = obterDbPostgres();
    const [atual] = await banco.select().from(produto).where(eq(produto.id, produtoId)).limit(1);
    if (!atual) {
      return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });
    }
    const existentes = await banco.select().from(produtoApresentacao).where(eq(produtoApresentacao.produtoId, produtoId));
    const { apresentacoes, ...campos } = parsed.data;
    const completas = apresentacoes ?? existentes.filter((a) => a.ativo).map((a) => ({ id: a.id, nome: a.nome, unidade: a.unidade, fatorBase: a.fatorBase, precoCentavos: a.precoCentavos, ativo: a.ativo }));
    const categoriaResultante = campos.categoria ?? atual.categoria;
    const tipoEstoqueResultante = campos.tipoEstoque ?? atual.tipoEstoque;
    if (categoriaResultante === "copao" && (tipoEstoqueResultante !== "preparado" || completas.length > 0)) {
      return NextResponse.json({ error: "Copão deve ser uma receita pronta, sem formas de venda." }, { status: 400 });
    }
    if (apresentacoes?.some((a) => a.id && !existentes.some((e) => e.id === a.id))) {
      return NextResponse.json({ error: "Apresentação não pertence ao produto" }, { status: 400 });
    }
    try {
      validarCadastroEstoque({ tipoEstoque: campos.tipoEstoque ?? atual.tipoEstoque, conteudoEmbalagemMl: campos.conteudoEmbalagemMl !== undefined ? campos.conteudoEmbalagemMl : atual.conteudoEmbalagemMl, volumeDoseMl: campos.volumeDoseMl !== undefined ? campos.volumeDoseMl : atual.volumeDoseMl, apresentacoes: completas });
    } catch (error) {
      return NextResponse.json({ error: (error as Error).message }, { status: 400 });
    }
    const updated = await banco.transaction(async (tx) => {
      if (campos.tipoEstoque) await validarMudancaTipoEstoque(produtoId, campos.tipoEstoque, tx);
      const [salvo] = await tx.update(produto).set({ ...campos, marca: campos.marca === undefined ? undefined : campos.marca?.trim() || null, updatedAt: new Date() }).where(eq(produto.id, produtoId)).returning();
      if (apresentacoes) {
        const ids = apresentacoes.flatMap((a) => a.id ? [a.id] : []);
        await tx.update(produtoApresentacao).set({ ativo: false }).where(ids.length ? and(eq(produtoApresentacao.produtoId, produtoId), notInArray(produtoApresentacao.id, ids)) : eq(produtoApresentacao.produtoId, produtoId));
        for (const a of apresentacoes) {
          const dados = { nome: a.nome, unidade: a.unidade, tipoSaldo: ["ml", "litro", "dose"].includes(a.unidade) ? "volume_aberto_ml" as const : "unidades_fechadas" as const, fatorBase: a.fatorBase, precoCentavos: a.precoCentavos, ativo: a.ativo };
          if (a.id) await tx.update(produtoApresentacao).set(dados).where(and(eq(produtoApresentacao.id, a.id), eq(produtoApresentacao.produtoId, produtoId)));
          else await tx.insert(produtoApresentacao).values({ ...dados, produtoId });
        }
      }
      return { ...salvo, apresentacoes: await tx.select().from(produtoApresentacao).where(eq(produtoApresentacao.produtoId, produtoId)) };
    });
    return NextResponse.json({ data: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    if (error instanceof ErroIntegridadeFicha) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ error: "Erro ao atualizar" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await checkAuth();
    const { id } = await params;

    // Soft delete
    const [deleted] = await obterDbPostgres()
      .update(produto)
      .set({ ativo: false, updatedAt: new Date() })
      .where(eq(produto.id, Number(id)))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });
    }

    return NextResponse.json({ data: deleted });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    return NextResponse.json({ error: "Erro ao deletar" }, { status: 500 });
  }
}
