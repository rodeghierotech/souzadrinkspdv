import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { registrarAjuste } from "@/lib/services/inventory-service";

const schema = z.object({
  produtoId: z.number().int().positive(),
  tipoSaldo: z.enum(["unidades_fechadas", "volume_aberto_ml"]),
  quantidadeBase: z.number().int().refine((n) => n !== 0, "Quantidade deve ser diferente de zero"),
  motivo: z.string().trim().min(1, "Motivo obrigatório"),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0].message }, { status: 400 });
    try {
      const movimento = db.transaction((tx) => registrarAjuste(parsed.data, tx));
      return NextResponse.json({ data: movimento }, { status: 201 });
    } catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
  } catch (error) {
    console.error("[POST /api/estoque/ajustes]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
