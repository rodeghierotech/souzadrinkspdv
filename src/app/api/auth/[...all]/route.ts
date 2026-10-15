import { auth } from "@/lib/auth";
import { getCorsHeaders } from "@/lib/auth-cors";
import { toNextJsHandler } from "better-auth/next-js";

const handler = toNextJsHandler(auth);
const ALLOWED_ORIGINS = [
  process.env.NEXT_PUBLIC_BETTER_AUTH_URL ?? "http://localhost:3000",
  process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
];

async function withCors(handlerFn: (request: Request) => Promise<Response>, request: Request) {
  const response = await handlerFn(request);

  for (const [key, value] of Object.entries(getCorsHeaders(request, ALLOWED_ORIGINS))) {
    if (value != null) response.headers.set(key, value);
  }

  return response;
}

export async function GET(request: Request) {
  return withCors(handler.GET, request);
}

export async function POST(request: Request) {
  return withCors(handler.POST, request);
}

export async function OPTIONS(request: Request) {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(request, ALLOWED_ORIGINS),
  });
}
