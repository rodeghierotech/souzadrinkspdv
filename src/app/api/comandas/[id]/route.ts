import { NextRequest, NextResponse } from "next/server";
import { obterDbPostgres } from "@/db/postgres";
import { comanda } from "@/db/schema.postgres";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { cancelarComanda, ErroComanda, obterExtratoComanda, obterItensComanda } from "@/lib/services/command-service";
import { ErroCaixaFechado } from "@/lib/services/cash-register-service";

async function checkAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
}

async function getComandaComItens(id: number) {
  const found = await obterDbPostgres()
    .select()
    .from(comanda)
    .where(eq(comanda.id, id))
    .limit(1);

  if (!found[0]) return null;

  const extrato = await obterExtratoComanda(id);
  return { ...found[0], total: extrato.saldoCentavos / 100, saldoCentavos: extrato.saldoCentavos, cliente: extrato.cliente, lancamentos: extrato.lancamentos, itens: await obterItensComanda(id) };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await checkAuth();
    const { id } = await params;
    const data = await getComandaComItens(Number(id));

    if (!data) {
      return NextResponse.json({ error: "Comanda não encontrada" }, { status: 404 });
    }

    return NextResponse.json({ data });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    if (error instanceof ErroCaixaFechado) return NextResponse.json({ code: error.code, error: error.message }, { status: 409 });
    if (error instanceof ErroComanda) return NextResponse.json({ code: error.code, error: error.message }, { status: error.status });
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

const updateSchema = z.object({
  status: z.enum(["aberta", "fechada", "cancelada"]).optional(),
  identificador: z.string().min(1).optional(),
  observacao: z.string().optional().nullable(),
});

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await checkAuth();
    const { id } = await params;
    const body = await request.json();
    const parsed = updateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0].message },
        { status: 400 }
      );
    }

    if (parsed.data.status === "cancelada") {
      const cancelada = await cancelarComanda(Number(id));
      return NextResponse.json({ data: { ...cancelada.comanda, saldoCentavos: 0, cliente: cancelada.cliente, lancamentos: cancelada.lancamentos, itens: [] } });
    }

    if (parsed.data.status === "fechada" && (await obterExtratoComanda(Number(id))).saldoCentavos !== 0) {
      return NextResponse.json({ code: "SALDO_PENDENTE", error: "A comanda só pode ser fechada com saldo zero" }, { status: 409 });
    }
    const updateData: Record<string, any> = { ...parsed.data };

    if (parsed.data.status === "fechada") {
      updateData.fechadaAt = new Date();
    }

    const [updated] = await obterDbPostgres()
      .update(comanda)
      .set(updateData)
      .where(eq(comanda.id, Number(id)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Comanda não encontrada" }, { status: 404 });
    }

    const data = await getComandaComItens(updated.id);
    return NextResponse.json({ data });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    if (error instanceof ErroCaixaFechado) return NextResponse.json({ code: error.code, error: error.message }, { status: 409 });
    if (error instanceof ErroComanda) return NextResponse.json({ code: error.code, error: error.message }, { status: error.status });
    return NextResponse.json({ error: "Erro ao atualizar comanda" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await checkAuth();
    const { id } = await params;

    const cancelada = await cancelarComanda(Number(id));
    return NextResponse.json({ data: cancelada.comanda });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    if (error instanceof ErroCaixaFechado) return NextResponse.json({ code: error.code, error: error.message }, { status: 409 });
    if (error instanceof ErroComanda) return NextResponse.json({ code: error.code, error: error.message }, { status: error.status });
    return NextResponse.json({ error: "Erro ao cancelar" }, { status: 500 });
  }
}
