import assert from "node:assert/strict";
import test from "node:test";
import { getCorsHeaders } from "./auth-cors";

test("usa o fallback local quando as origens configuradas não existem", () => {
  const headers = getCorsHeaders(new Request("http://localhost:3000/api/auth/test"), []);

  assert.equal(headers["Access-Control-Allow-Origin"], "http://localhost:3000");
});
