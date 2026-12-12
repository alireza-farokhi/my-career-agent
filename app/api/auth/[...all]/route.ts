import { env } from "cloudflare:workers";
import { getAuth } from "@/lib/auth";
import { checkTurnstile, type TurnstileBindings } from "@/lib/turnstile";

async function handleAuth(request: Request) {
  const bindings = env as TurnstileBindings & { SIGNUP_CHALLENGE_LIMIT: RateLimit };
  const path = new URL(request.url).pathname.replace(/\/+$/, "");
  if (request.method === "POST" && bindings.TURNSTILE_SITE_KEY && decodeURIComponent(path) === "/api/auth/sign-up/email") {
    const key = request.headers.get("CF-Connecting-IP") ?? "unknown-client";
    if (!(await bindings.SIGNUP_CHALLENGE_LIMIT.limit({ key })).success) {
      return Response.json({ message: "Too many attempts. Wait a minute and try again." }, { status: 429 });
    }
    const rejected = await checkTurnstile(request, "signup", bindings);
    if (rejected) return rejected;
  }
  return getAuth().handler(request);
}

export { handleAuth as GET, handleAuth as POST };
