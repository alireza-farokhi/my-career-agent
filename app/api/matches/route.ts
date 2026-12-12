import { env } from "cloudflare:workers";
import { hiringMarkets, rerankVacancies, shortlistVacancies, type MatchInput } from "@/lib/matching";
import { getVacancies } from "@/lib/vacancies";
import { checkTurnstile, type TurnstileBindings } from "@/lib/turnstile";

type Bindings = TurnstileBindings & { AI: Ai; DB: D1Database; MATCH_LIMIT: RateLimit };

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function problem(message: string, status: number) {
  return json({ error: { message } }, status);
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json") || !request.body) {
    return problem("Send your profile and preferences as JSON.", 415);
  }
  const bindings = env as Bindings;
  const { success } = await bindings.MATCH_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") ?? "unknown-client" });
  if (!success) return problem("Too many match requests. Try again in a minute.", 429);
  const rejected = await checkTurnstile(request, "match", bindings);
  if (rejected) return rejected;

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let payload = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > 256_000) {
        await reader.cancel();
        return problem("This profile is too large. Shorten your experience and try again.", 413);
      }
      payload += decoder.decode(chunk.value, { stream: true });
    }
    payload += decoder.decode();
  } finally {
    reader.releaseLock();
  }

  let input: Partial<MatchInput>;
  try {
    input = JSON.parse(payload);
  } catch {
    return problem("We couldn’t read your profile. Try again.", 400);
  }
  if (!input || typeof input.experience !== "string" || !input.experience.trim() || input.experience.length > 50_000
    || typeof input.skills !== "string" || input.skills.length > 500 || typeof input.role !== "string"
    || !input.role.trim() || input.role.length > 100 || !Array.isArray(input.markets)
    || input.markets.length < 1 || input.markets.length > 4 || input.markets.some((market) => !hiringMarkets.includes(market))) {
    return problem("Add experience, a target role, and at least one hiring market.", 400);
  }
  try {
    const vacancies = await getVacancies(bindings.DB);
    if (!vacancies.length) return problem("The vacancy catalogue is still loading. Try again shortly.", 503);
    const profile = { experience: input.experience, skills: input.skills, role: input.role, markets: input.markets };
    const shortlist = shortlistVacancies(vacancies, profile);
    return json({ matches: shortlist.length ? await rerankVacancies(bindings.AI, shortlist, profile) : [] });
  } catch {
    return problem("We couldn’t rank vacancies right now. Try again shortly.", 502);
  }
}
