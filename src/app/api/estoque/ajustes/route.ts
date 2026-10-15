import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { obterDbPostgres } from "@/db/postgres";
import { registrarAjuste, registrarContagem } from "@/lib/services/inventory-service";

const camposComuns = {
  produtoId: z.number().int().positive(),
  tipoSaldo: z.enum(["unidades_fechadas", "volume_aberto_ml"]),
  motivo: z.string().trim().min(1, "Motivo obrigatório"),
};
const schema = z.union([
  z.object({ ...camposComuns, modo: z.literal("contagem"), quantidadeContada: z.number().int().safe().nonnegative() }),
  z.object({ ...camposComuns, modo: z.literal("ajuste").optional(), quantidadeBase: z.number().int().safe().refine((n) => n !== 0, "Quantidade deve ser diferente de zero") }),
]);

export async function POST(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.errors[0].message }, { status: 400 });
    try {
      const movimento = await obterDbPostgres().transaction(async (tx) => parsed.data.modo === "contagem" ? registrarContagem(parsed.data, tx) : registrarAjuste(parsed.data, tx));
      return NextResponse.json({ data: movimento }, { status: 201 });
    } catch (error) { return NextResponse.json({ error: (error as Error).message }, { status: 400 }); }
  } catch (error) {
    console.error("[POST /api/estoque/ajustes]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
