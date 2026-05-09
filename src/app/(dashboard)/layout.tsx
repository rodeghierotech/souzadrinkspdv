import { Sidebar } from "@/components/layout/sidebar";
import { BottomNav } from "@/components/layout/bottom-nav";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login");
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Sidebar: hidden no mobile, visível em md+ */}
      <Sidebar user={session.user} />

      {/* Main: no mobile, padding-bottom para não sobrepor com BottomNav */}
      <main className="flex-1 overflow-hidden flex flex-col min-w-0 pb-16 md:pb-0">
        {children}
      </main>

      {/* Bottom nav: só no mobile */}
      <BottomNav />
    </div>
  );
}
