import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { venda, vendaItem, produto } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { z, ZodError } from "zod";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

async function checkAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
  return session;
}

// ─── Cálculo de desconto — fonte única de verdade ────────────────────────────
// Toda validação e arredondamento acontece aqui, no servidor.
// O frontend calcula para exibição; o backend recalcula para salvar.

function calcularDesconto(
  subtotal: number,
  descontoValor?: number,
  descontoPercentual?: number
): { valorDesconto: number; totalFinal: number } {
  // Arredondar o subtotal base antes de qualquer cálculo
  const base = Math.round(subtotal * 100) / 100;

  if (descontoPercentual != null && descontoPercentual > 0) {
    if (descontoPercentual > 100) throw new Error("Percentual de desconto não pode exceder 100%");
    const valorDesconto = Math.round(base * descontoPercentual) / 100;
    const totalFinal = Math.round((base - valorDesconto) * 100) / 100;
    if (totalFinal < 0) throw new Error("Desconto maior que o total");
    return { valorDesconto, totalFinal };
  }

  if (descontoValor != null && descontoValor > 0) {
    const valorDesconto = Math.round(descontoValor * 100) / 100;
    if (valorDesconto > base) throw new Error("Desconto maior que o total");
    const totalFinal = Math.round((base - valorDesconto) * 100) / 100;
    return { valorDesconto, totalFinal };
  }

  // Sem desconto
  return { valorDesconto: 0, totalFinal: base };
}

const itemSchema = z.object({
  produtoId: z.number().int().positive(),
  quantidade: z.number().int().positive(),
});

const vendaSchema = z.object({
  itens: z.array(itemSchema).min(1, "Pelo menos 1 item é obrigatório"),
  formaPagamento: z.enum(["dinheiro", "cartao", "pix"]),
  valorRecebido: z.number().positive().optional(),
  // Desconto: apenas um pode ser fornecido por venda
  descontoValor: z.number().min(0).optional(),
  descontoPercentual: z.number().min(0).max(100).optional(),
});

export async function GET(request: NextRequest) {
  try {
    await checkAuth();
    const { searchParams } = new URL(request.url);
    const limit = Math.min(Number(searchParams.get("limit") || "50"), 100);

    // ✅ Otimizado: 1 query com JOINs em vez de N+1
    const rows = await db
      .select({
        venda: venda,
        item: vendaItem,
      })
      .from(venda)
      .leftJoin(vendaItem, eq(vendaItem.vendaId, venda.id))
      .orderBy(desc(venda.createdAt))
      .limit(limit * 10); // fetch mais pra agrupar

    // Reagrupar resultado no servidor
    const vendasMap = new Map<number, any>();
    rows.forEach((row) => {
      if (!vendasMap.has(row.venda.id)) {
        vendasMap.set(row.venda.id, { ...row.venda, itens: [] });
      }
      if (row.item) {
        vendasMap.get(row.venda.id)!.itens.push(row.item);
      }
    });

    const vendasComItens = Array.from(vendasMap.values()).slice(0, limit);

    return NextResponse.json({ data: vendasComItens });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validação", details: error.errors },
        { status: 400 }
      );
    }
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    console.error("[GET /api/vendas]", {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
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

    const { itens, formaPagamento, valorRecebido, descontoValor, descontoPercentual } = parsed.data;

    // Não permitir os dois tipos de desconto simultaneamente
    if (descontoValor != null && descontoPercentual != null &&
        descontoValor > 0 && descontoPercentual > 0) {
      return NextResponse.json(
        { error: "Informe apenas um tipo de desconto (valor ou percentual)" },
        { status: 400 }
      );
    }

    // Buscar produtos e calcular subtotal
    const itensComProdutos = await Promise.all(
      itens.map(async (item) => {
        const [prod] = await db
          .select()
          .from(produto)
          .where(eq(produto.id, item.produtoId))
          .limit(1);

        if (!prod) throw new Error(`Produto ${item.produtoId} não encontrado`);
        if (!prod.ativo) throw new Error(`Produto "${prod.nome}" está inativo`);

        return {
          produto: prod,
          quantidade: item.quantidade,
          subtotal: Math.round(prod.preco * item.quantidade * 100) / 100,
        };
      })
    );

    // Subtotal = soma dos itens (arredondada)
    const subtotal = Math.round(
      itensComProdutos.reduce((acc, i) => acc + i.subtotal, 0) * 100
    ) / 100;

    // Calcular desconto e total final (servidor é fonte da verdade)
    let valorDesconto = 0;
    let totalFinal = subtotal;

    try {
      ({ valorDesconto, totalFinal } = calcularDesconto(
        subtotal,
        descontoValor,
        descontoPercentual
      ));
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : "Erro no desconto" },
        { status: 400 }
      );
    }

    // Validar valor recebido contra totalFinal (não subtotal)
    let troco: number | null = null;
    if (formaPagamento === "dinheiro") {
      if (!valorRecebido || valorRecebido < totalFinal) {
        return NextResponse.json(
          { error: "Valor recebido insuficiente para o total final" },
          { status: 400 }
        );
      }
      troco = Math.round((valorRecebido - totalFinal) * 100) / 100;
    }

    // Inserir venda com todos os campos
    const [novaVenda] = await db
      .insert(venda)
      .values({
        total: subtotal,
        descontoValor: (descontoValor && descontoValor > 0) ? descontoValor : null,
        descontoPercentual: (descontoPercentual && descontoPercentual > 0) ? descontoPercentual : null,
        totalFinal,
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
