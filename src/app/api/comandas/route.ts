import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { comanda, comandaItem, produto } from "@/db/schema";
import type { StatusComanda } from "@/db/schema";
import { eq, desc, and, gte, lt, SQL } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

const comandaSchema = z.object({
  identificador: z.string().min(1, "Identificador é obrigatório"),
  observacao: z.string().optional(),
});

async function checkAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
  return session;
}

/**
 * Converte uma data "YYYY-MM-DD" para timestamps Unix (segundos)
 * correspondentes ao início e fim daquele dia em horário local.
 * SQLite guarda created_at como unix timestamp em seconds.
 */
function dayToUnixRange(dateStr: string): { start: number; end: number } | null {
  // Validação simples do formato
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;

  const [year, month, day] = dateStr.split("-").map(Number);
  // Usar UTC para evitar problemas de fuso — comparação consistente
  const start = Math.floor(Date.UTC(year, month - 1, day) / 1000);
  const end = start + 86400; // + 24h em segundos
  return { start, end };
}

export async function GET(request: NextRequest) {
  try {
    await checkAuth();

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "aberta";
    const limit = Math.min(Number(searchParams.get("limit") || "100"), 200);
    const dateStr = searchParams.get("date"); // "YYYY-MM-DD" ou null

    // Montar condições WHERE dinamicamente
    const conditions: SQL[] = [];

    const validStatuses = ["aberta", "fechada", "cancelada"] as const;
    if (status !== "todos" && validStatuses.includes(status as StatusComanda)) {
      conditions.push(eq(comanda.status, status as StatusComanda));
    }

    if (dateStr) {
      const range = dayToUnixRange(dateStr);
      if (range) {
        // created_at no SQLite é unix timestamp em segundos (drizzle mode: "timestamp")
        // Drizzle converte Date <-> unix internamente; comparamos com Date objects
        const startDate = new Date(range.start * 1000);
        const endDate = new Date(range.end * 1000);
        conditions.push(gte(comanda.createdAt, startDate));
        conditions.push(lt(comanda.createdAt, endDate));
      }
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const comandas = await db
      .select()
      .from(comanda)
      .where(whereClause)
      .orderBy(desc(comanda.createdAt))
      .limit(limit);

    // Buscar itens de cada comanda
    const comandasComItens = await Promise.all(
      comandas.map(async (c) => {
        const itens = await db
          .select({
            id: comandaItem.id,
            comandaId: comandaItem.comandaId,
            produtoId: comandaItem.produtoId,
            quantidade: comandaItem.quantidade,
            precoUnitario: comandaItem.precoUnitario,
            subtotal: comandaItem.subtotal,
            createdAt: comandaItem.createdAt,
            produto: produto,
          })
          .from(comandaItem)
          .innerJoin(produto, eq(comandaItem.produtoId, produto.id))
          .where(eq(comandaItem.comandaId, c.id));

        return { ...c, itens };
      })
    );

    return NextResponse.json({ data: comandasComItens });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    console.error("[GET /api/comandas]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await checkAuth();

    const body = await request.json();
    const parsed = comandaSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0].message },
        { status: 400 }
      );
    }

    const [nova] = await db
      .insert(comanda)
      .values({
        identificador: parsed.data.identificador,
        observacao: parsed.data.observacao || null,
        status: "aberta",
        total: 0,
      })
      .returning();

    return NextResponse.json({ data: { ...nova, itens: [] } }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    console.error("[POST /api/comandas]", error);
    return NextResponse.json({ error: "Erro ao criar comanda" }, { status: 500 });
  }
}
