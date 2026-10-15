import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { buscarClientes, criarClienteEComanda, ErroComanda } from "@/lib/services/command-service";

async function checkAuth() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new Error("Unauthorized");
}
const schema = z.object({ nome: z.string().trim().min(1), telefone: z.string().trim().optional().nullable(), observacao: z.string().trim().optional().nullable() });

export async function GET(request: NextRequest) {
  try {
    await checkAuth();
    const termo = new URL(request.url).searchParams.get("q") ?? "";
    return NextResponse.json({ data: await buscarClientes(termo) });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await checkAuth();
    const input = schema.parse(await request.json());
    return NextResponse.json({ data: await criarClienteEComanda(input) }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    if (error instanceof z.ZodError || error instanceof ErroComanda) return NextResponse.json({ code: error instanceof ErroComanda ? error.code : "VALIDACAO", error: error instanceof z.ZodError ? error.errors[0].message : error.message }, { status: error instanceof ErroComanda ? error.status : 400 });
    console.error("[POST /api/clientes]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
