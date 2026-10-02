import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { comanda, comandaItem, produto } from "@/db/schema";
import { eq, desc, and, gte, lt, SQL } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { criarClienteEComanda, ErroComanda, obterExtratoComanda } from "@/lib/services/command-service";

const comandaSchema = z.object({
  identificador: z.string().min(1, "Identificador é obrigatório"),
  telefone: z.string().optional().nullable(),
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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [year, month, day] = dateStr.split("-").map(Number);
  const start = Math.floor(Date.UTC(year, month - 1, day) / 1000);
  const end = start + 86400;
  return { start, end };
}

/**
 * Converte "YYYY-MM-DD" para Date UTC início do dia (00:00:00)
 */
function dateStrToUTCStart(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
}

/**
 * Converte "YYYY-MM-DD" para Date UTC fim do dia (23:59:59)
 */
function dateStrToUTCEnd(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 23, 59, 59));
}

export async function GET(request: NextRequest) {
  try {
    await checkAuth();

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "aberta";
    const limit = Math.min(Number(searchParams.get("limit") || "100"), 200);
    const dateStr = searchParams.get("date");         // dia exato "YYYY-MM-DD"
    const dataInicio = searchParams.get("dataInicio"); // início do período
    const dataFim = searchParams.get("dataFim");       // fim do período

    const conditions: SQL[] = [];

    if (status !== "todos") {
      conditions.push(eq(comanda.status, status as any));
    }

    // Filtro por dia exato (mantém compatibilidade com DateFilter existente)
    if (dateStr && !dataInicio && !dataFim) {
      const range = dayToUnixRange(dateStr);
      if (range) {
        conditions.push(gte(comanda.createdAt, new Date(range.start * 1000)));
        conditions.push(lt(comanda.createdAt, new Date(range.end * 1000)));
      }
    }

    // Filtro por período (dataInicio até dataFim, ambos inclusivos)
    if (dataInicio) {
      const d = dateStrToUTCStart(dataInicio);
      if (d) conditions.push(gte(comanda.createdAt, d));
    }
    if (dataFim) {
      const d = dateStrToUTCEnd(dataFim);
      if (d) conditions.push(lt(comanda.createdAt, new Date(d.getTime() + 1000)));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // ✅ Otimizado: 1 query com JOINs em vez de N+1
    const rows = await db
      .select({
        comanda: comanda,
        item: comandaItem,
        produto: produto,
      })
      .from(comanda)
      .leftJoin(comandaItem, eq(comandaItem.comandaId, comanda.id))
      .leftJoin(produto, eq(comandaItem.produtoId, produto.id))
      .where(whereClause)
      .orderBy(desc(comanda.createdAt))
      .limit(limit * 10); // fetch mais pra agrupar

    // Reagrupar resultado no servidor
    const comandasMap = new Map<number, any>();
    rows.forEach((row) => {
      if (!comandasMap.has(row.comanda.id)) {
        const extrato = obterExtratoComanda(row.comanda.id);
        comandasMap.set(row.comanda.id, { ...row.comanda, total: extrato.saldoCentavos / 100, saldoCentavos: extrato.saldoCentavos, cliente: extrato.cliente, lancamentos: extrato.lancamentos, itens: [] });
      }
      if (row.item) {
        comandasMap.get(row.comanda.id)!.itens.push({
          ...row.item,
          produto: row.produto,
        });
      }
    });

    const comandasComItens = Array.from(comandasMap.values()).slice(0, limit);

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

    const criada = criarClienteEComanda({ nome: parsed.data.identificador, telefone: parsed.data.telefone, observacao: parsed.data.observacao });
    const nova = criada.comanda;

    return NextResponse.json({ data: { ...nova, cliente: criada.cliente, saldoCentavos: 0, lancamentos: [], itens: [] } }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    if (error instanceof ErroComanda) return NextResponse.json({ code: error.code, error: error.message }, { status: error.status });
    console.error("[POST /api/comandas]", error);
    return NextResponse.json({ error: "Erro ao criar comanda" }, { status: 500 });
  }
}
