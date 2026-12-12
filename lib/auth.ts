/// <reference types="@cloudflare/workers-types" />

import { betterAuth } from "better-auth";
import { env } from "cloudflare:workers";

type AuthBindings = {
  DB?: D1Database;
  BETTER_AUTH_SECRET?: string;
  BETTER_AUTH_URL?: string;
};

function createAuth() {
  const { DB, BETTER_AUTH_SECRET, BETTER_AUTH_URL } = env as AuthBindings;

  if (!DB || !BETTER_AUTH_SECRET || !BETTER_AUTH_URL) {
    const missing = [
      !DB && "DB",
      !BETTER_AUTH_SECRET && "BETTER_AUTH_SECRET",
      !BETTER_AUTH_URL && "BETTER_AUTH_URL",
    ].filter(Boolean);

    throw new Error(`Missing auth bindings: ${missing.join(", ")}.`);
  }

  return betterAuth({
    appName: "My Job Agent",
    database: DB,
    secret: BETTER_AUTH_SECRET,
    baseURL: BETTER_AUTH_URL,
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        "/sign-up/email": { window: 60, max: 5 },
        "/sign-in/email": { window: 60, max: 10 },
      },
    },
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  return (auth ??= createAuth());
}

export function getSession(headers: Headers) {
  return getAuth().api.getSession({ headers });
}
