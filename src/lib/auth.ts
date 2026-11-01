import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db";
import * as schema from "@/db/schema.postgres";

const BASE_URL = process.env.BETTER_AUTH_URL || "http://localhost:3000";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),

  emailAndPassword: {
    enabled: true,
    disableSignUp: process.env.DEMO_DISABLE_SIGNUP === "true",
    requireEmailVerification: false,
    minPasswordLength: 8,
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,   // 7 dias
    updateAge: 60 * 60 * 24,        // renovar sessão a cada 24h
    cookieCache: {
      enabled: true,
      // As telas do PDV carregam várias rotas autenticadas de uma vez. Um cache
      // curto fazia todas consultarem a tabela session simultaneamente quando
      // expirava, esgotando o pooler e levando a statement_timeout.
      maxAge: 60 * 60,
    },
  },

  // Origens confiáveis — previne ataques CSRF
  // Adicione aqui o domínio de produção quando for deployar
  trustedOrigins: [
    BASE_URL,
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ],

  secret: process.env.BETTER_AUTH_SECRET!,
  baseURL: BASE_URL,
});

export type Session = typeof auth.$Infer.Session;
export type User = typeof auth.$Infer.Session.user;
