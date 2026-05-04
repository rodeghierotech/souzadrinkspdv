import { NextRequest, NextResponse } from "next/server";

// Rotas que NÃO exigem autenticação
const PUBLIC_ROUTES = ["/login"];

// Rotas de API do Better Auth — nunca interceptar
const AUTH_API_PREFIX = "/api/auth";

// Arquivos estáticos e internos do Next.js — nunca interceptar
const STATIC_PREFIXES = ["/_next/", "/favicon.ico", "/public/"];

function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.some((route) => pathname === route || pathname.startsWith(route + "/"));
}

function isStaticAsset(pathname: string): boolean {
  return STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Better Auth seta o cookie com dois possíveis nomes:
 *   - "better-auth.session_token"           (HTTP / desenvolvimento)
 *   - "__Secure-better-auth.session_token"  (HTTPS / produção)
 *
 * A presença do cookie é a verificação RÁPIDA no middleware.
 * A validação REAL da sessão (contra o banco) acontece no
 * (dashboard)/layout.tsx via auth.api.getSession().
 *
 * Resultado: proteção em dois níveis:
 *   1. Middleware — bloqueia sem cookie (rápido, sem I/O)
 *   2. Layout     — valida sessão no banco (seguro, completo)
 */
function getSessionCookie(request: NextRequest): string | undefined {
  return (
    request.cookies.get("better-auth.session_token")?.value ||
    request.cookies.get("__Secure-better-auth.session_token")?.value
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Nunca interceptar arquivos estáticos
  if (isStaticAsset(pathname)) {
    return NextResponse.next();
  }

  // 2. Nunca interceptar rotas internas do Better Auth
  if (pathname.startsWith(AUTH_API_PREFIX)) {
    return NextResponse.next();
  }

  const sessionToken = getSessionCookie(request);
  const isAuthenticated = Boolean(sessionToken);

  // 3. Rota pública (ex: /login)
  if (isPublicRoute(pathname)) {
    // Usuário JÁ autenticado tentando acessar /login → redirecionar para /pdv
    // Evita o loop: /pdv → (sem auth) → /login → (com auth) → /pdv
    if (isAuthenticated) {
      return NextResponse.redirect(new URL("/pdv", request.url));
    }
    return NextResponse.next();
  }

  // 4. Rota protegida sem sessão → redirecionar para /login
  if (!isAuthenticated) {
    const loginUrl = new URL("/login", request.url);
    // Salvar rota original para redirecionar após login
    // Encode para evitar problemas com caracteres especiais
    loginUrl.searchParams.set("callbackUrl", encodeURIComponent(pathname));
    return NextResponse.redirect(loginUrl);
  }

  // 5. Rota protegida com sessão → prosseguir
  return NextResponse.next();
}

export const config = {
  /*
   * Interceptar TUDO, exceto:
   *   - arquivos estáticos do Next.js (_next/static, _next/image)
   *   - favicon
   *   - arquivos com extensão (imagens, fontes, etc.)
   */
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2|ttf|otf)$).*)",
  ],
};
