import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { ErroCaixaFechado } from "@/lib/services/cash-register-service";
import { ErroComanda, estornarRecebimento, receberComanda } from "@/lib/services/command-service";

async function checkAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
}
const receberSchema = z.object({
  idempotencyKey: z.string().trim().min(1).max(200),
  valorCentavos: z.number().int().nonnegative(),
  descontoCentavos: z.number().int().nonnegative().optional().default(0),
  parcelas: z.array(z.object({ formaPagamento: z.enum(["dinheiro", "cartao", "pix"]), tipoCartao: z.enum(["debito", "credito"]).optional(), valorCentavos: z.number().int().positive() })).min(1),
  valorRecebidoDinheiroCentavos: z.number().int().nonnegative().optional(),
});
const estornoSchema = z.object({ recebimentoId: z.number().int().positive() });

function erro(error: unknown) {
  if (error instanceof Error && error.message === "Unauthorized") return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (error instanceof ErroCaixaFechado) return NextResponse.json({ code: error.code, error: error.message }, { status: 409 });
  if (error instanceof ErroComanda) return NextResponse.json({ code: error.code, error: error.message }, { status: error.status });
  if (error instanceof z.ZodError) return NextResponse.json({ code: "VALIDACAO", error: error.errors[0].message }, { status: 400 });
  console.error("[api/comandas/:id/recebimentos]", error);
  return NextResponse.json({ error: "Erro interno" }, { status: 500 });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await checkAuth();
    const { id } = await params;
    const input = receberSchema.parse(await request.json());
    return NextResponse.json({ data: await receberComanda({ ...input, comandaId: Number(id) }) }, { status: 201 });
  } catch (error) { return erro(error); }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await checkAuth();
    const { id } = await params;
    const input = estornoSchema.parse(await request.json());
    return NextResponse.json({ data: await estornarRecebimento(Number(id), input.recebimentoId) });
  } catch (error) { return erro(error); }
}
