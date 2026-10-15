import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { DashboardPeriodError, dashboardPeriodFromSearchParams } from "@/lib/domain/dashboard-period";
import { obterDashboardV1 } from "@/lib/services/dashboard-service";

export async function GET(request: Request) {
  try {
    if (!await auth.api.getSession({ headers: await headers() })) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    const params = new URL(request.url).searchParams;
    return NextResponse.json({ data: await obterDashboardV1(dashboardPeriodFromSearchParams(params)) });
  } catch (error) {
    if (error instanceof DashboardPeriodError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("[GET /api/dashboard]", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
