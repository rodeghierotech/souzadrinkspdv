import { Sidebar } from "@/components/layout/sidebar";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

/**
 * Layout protegido — Segunda camada de segurança (depois do middleware).
 *
 * O middleware bloqueia pelo cookie (sem I/O, rápido).
 * Este layout valida a sessão no banco (com I/O, seguro).
 *
 * Isso garante que:
 * - tokens expirados / invalidados são detectados aqui
 * - o user object está disponível para toda a árvore de componentes
 * - não existe forma de acessar /pdv, /comandas ou /produtos sem auth
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Validação server-side contra o banco de dados
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  // Sessão inválida, expirada ou ausente → forçar login
  // Não usa callbackUrl aqui pois o middleware já cuida disso
  if (!session) {
    redirect("/login");
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <Sidebar user={session.user} />
      <main className="flex-1 overflow-hidden flex flex-col min-w-0">
        {children}
      </main>
    </div>
  );
}
