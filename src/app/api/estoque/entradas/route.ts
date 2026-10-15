import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { obterDbPostgres } from "@/db/postgres";
import { registrarEntrada } from "@/lib/services/inventory-service";
import { ErroConflitoIdempotencia, registrarCompra } from "@/lib/services/purchase-service";

const item = z.object({ produtoId: z.number().int().positive(), apresentacaoId: z.number().int().positive(), quantidade: z.number().int().positive() });
const schema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("saldo_inicial"), ...item.shape, observacao: z.string().optional() }),
  z.object({ tipo: z.literal("compra"), idempotencyKey: z.string().trim().min(1), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), custoTotalCentavos: z.number().int().positive(), observacao: z.string().optional(), itens: z.array(item).min(1) }),
]);

export async function POST(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0].message }, { status: 400 });
    try {
      const resultado = await obterDbPostgres().transaction(async (tx) => parsed.data.tipo === "compra"
        ? registrarCompra(parsed.data, tx)
        : registrarEntrada(parsed.data, tx));
      return NextResponse.json({ data: resultado }, { status: 201 });
    } catch (error) {
      if (error instanceof ErroConflitoIdempotencia) return NextResponse.json({ code: error.code, error: "Esta tentativa de compra já foi usada com outros dados. Revise e envie uma nova operação." }, { status: 409 });
      return NextResponse.json({ error: (error as Error).message }, { status: 400 });
    }
  } catch (error) {
    console.error("[POST /api/estoque/entradas]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
