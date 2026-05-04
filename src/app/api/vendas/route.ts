import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { venda, vendaItem, produto } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

async function checkAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
  return session;
}

const itemSchema = z.object({
  produtoId: z.number().int().positive(),
  quantidade: z.number().int().positive(),
});

const vendaSchema = z.object({
  itens: z.array(itemSchema).min(1, "Pelo menos 1 item é obrigatório"),
  formaPagamento: z.enum(["dinheiro", "cartao", "pix"]),
  valorRecebido: z.number().positive().optional(),
});

export async function GET(request: NextRequest) {
  try {
    await checkAuth();
    const { searchParams } = new URL(request.url);
    const limit = Math.min(Number(searchParams.get("limit") || "50"), 100);

    const vendas = await db
      .select()
      .from(venda)
      .orderBy(desc(venda.createdAt))
      .limit(limit);

    // Fetch items for each venda
    const vendasComItens = await Promise.all(
      vendas.map(async (v) => {
        const itens = await db
          .select()
          .from(vendaItem)
          .where(eq(vendaItem.vendaId, v.id));
        return { ...v, itens };
      })
    );

    return NextResponse.json({ data: vendasComItens });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    console.error("[GET /api/vendas]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await checkAuth();

    const body = await request.json();
    const parsed = vendaSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0].message },
        { status: 400 }
      );
    }

    const { itens, formaPagamento, valorRecebido } = parsed.data;

    // Buscar produtos e calcular totais
    const itensComProdutos = await Promise.all(
      itens.map(async (item) => {
        const [prod] = await db
          .select()
          .from(produto)
          .where(eq(produto.id, item.produtoId))
          .limit(1);

        if (!prod) {
          throw new Error(`Produto ${item.produtoId} não encontrado`);
        }
        if (!prod.ativo) {
          throw new Error(`Produto "${prod.nome}" está inativo`);
        }

        return {
          produto: prod,
          quantidade: item.quantidade,
          subtotal: prod.preco * item.quantidade,
        };
      })
    );

    // Total preciso (somar subtotais individuais, sem float acumulado)
    const total = itensComProdutos.reduce((acc, i) => acc + i.subtotal, 0);

    // Calcular troco apenas para pagamento em dinheiro
    let troco: number | null = null;
    if (formaPagamento === "dinheiro") {
      if (!valorRecebido || valorRecebido < total) {
        return NextResponse.json(
          { error: "Valor recebido insuficiente" },
          { status: 400 }
        );
      }
      // Arredondar troco a 2 casas para evitar floating-point errors (ex: 0.1 + 0.2)
      troco = Math.round((valorRecebido - total) * 100) / 100;
    }

    // Inserir venda
    const [novaVenda] = await db
      .insert(venda)
      .values({
        total,
        formaPagamento,
        valorRecebido: valorRecebido ?? null,
        troco,
      })
      .returning();

    // Inserir itens
    const novosItens = await db
      .insert(vendaItem)
      .values(
        itensComProdutos.map((i) => ({
          vendaId: novaVenda.id,
          produtoId: i.produto.id,
          nomeProduto: i.produto.nome,
          quantidade: i.quantidade,
          precoUnitario: i.produto.preco,
          subtotal: i.subtotal,
        }))
      )
      .returning();

    return NextResponse.json(
      { data: { ...novaVenda, itens: novosItens } },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    console.error("[POST /api/vendas]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Erro ao registrar venda" },
      { status: 500 }
    );
  }
}
