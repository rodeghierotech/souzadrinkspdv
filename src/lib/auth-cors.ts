const DEFAULT_ALLOWED_ORIGIN = "http://localhost:3000";

export function getCorsHeaders(request: Request, allowedOrigins: readonly string[]) {
  const origin = request.headers.get("origin");
  const allowOrigin = origin !== null && allowedOrigins.includes(origin)
    ? origin
    : allowedOrigins[0] ?? DEFAULT_ALLOWED_ORIGIN;

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Credentials": "true",
  };
}
