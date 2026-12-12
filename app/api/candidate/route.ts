import { env } from "cloudflare:workers";
import { getSession } from "@/lib/auth";
import { getCandidateProfile, getSavedVacancies, prepareCandidateProfile, prepareSaveVacancy } from "@/lib/candidate";
import { hiringMarkets, type MatchInput } from "@/lib/matching";
import { isCvProfile, profileForMatching } from "@/lib/cv-profile";

const { DB } = env as { DB: D1Database };

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const session = await getSession(request.headers);
  if (!session) return json({ error: "Sign in to view your account." }, 401);
  const [profile, saved] = await Promise.all([
    getCandidateProfile(DB, session.user.id),
    getSavedVacancies(DB, session.user.id),
  ]);
  return json({ profile, saved });
}

export async function PUT(request: Request) {
  if (request.headers.get("Origin") !== new URL(request.url).origin) {
    return json({ error: "Open My Job Agent to make changes to your account." }, 403);
  }
  const session = await getSession(request.headers);
  if (!session) return json({ error: "Sign in to make changes to your account." }, 401);
  if (!request.body || !request.headers.get("Content-Type")?.startsWith("application/json")) {
    return json({ error: "Send changes as JSON." }, 415);
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 256_000) {
        await reader.cancel();
        return json({ error: "Your profile is too large." }, 413);
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  let input: Partial<MatchInput> & { action?: string; vacancyId?: string; status?: string; cvProfile?: unknown };
  try {
    input = JSON.parse(body);
  } catch {
    return json({ error: "We couldn’t read your changes." }, 400);
  }
  if (!input || typeof input !== "object") return json({ error: "Invalid account change." }, 400);

  const userId = session.user.id;
  if (input.action === "profile" || input.action === "import") {
    const cvProfile = isCvProfile(input.cvProfile) ? input.cvProfile : null;
    if (!cvProfile && input.cvProfile != null) return json({ error: "Check the details in your CV profile." }, 400);
    const { experience, skills } = cvProfile ? profileForMatching(cvProfile) : input;
    if (typeof experience !== "string" || !experience.trim() || experience.length > 50_000
      || typeof skills !== "string" || skills.length > 500 || typeof input.role !== "string"
      || !input.role.trim() || input.role.length > 100 || !Array.isArray(input.markets)
      || !input.markets.length || input.markets.length > 4 || input.markets.some((market) => !hiringMarkets.includes(market))) {
      return json({ error: "Add your experience, a target role, and at least one hiring market." }, 400);
    }
    const profile = prepareCandidateProfile(DB, userId, {
      experience: experience.trim(), skills: skills.trim(), role: input.role.trim(), markets: [...new Set(input.markets)], cvProfile,
    }, input.action === "import");
    if (input.action === "import" && input.vacancyId !== undefined) {
      if (typeof input.vacancyId !== "string" || !/^\d{1,32}$/.test(input.vacancyId)) {
        return json({ error: "Choose a valid vacancy." }, 400);
      }
      const vacancy = await DB.prepare("SELECT id FROM vacancies WHERE id = ?").bind(input.vacancyId).first();
      if (!vacancy) return json({ error: "This vacancy is unavailable." }, 404);
      await DB.batch([profile, prepareSaveVacancy(DB, userId, input.vacancyId)]);
      return json({ saved: true });
    }
    await profile.run();
    return json({ profile: await getCandidateProfile(DB, userId) });
  }
  if (typeof input.vacancyId !== "string" || !/^\d{1,32}$/.test(input.vacancyId)) {
    return json({ error: "Choose a valid vacancy." }, 400);
  }
  if (input.action === "save") {
    const vacancy = await DB.prepare("SELECT id FROM vacancies WHERE id = ?").bind(input.vacancyId).first();
    if (!vacancy) return json({ error: "This vacancy is unavailable." }, 404);
    await prepareSaveVacancy(DB, userId, input.vacancyId).run();
    return json({ saved: true });
  }
  if (input.action === "status" && (input.status === "saved" || input.status === "applied")) {
    const result = await DB.prepare(`
      UPDATE candidate_saved_vacancies SET status = ? WHERE user_id = ? AND vacancy_id = ?
    `).bind(input.status, userId, input.vacancyId).run();
    return result.meta.changes ? json({ status: input.status }) : json({ error: "Save this vacancy first." }, 404);
  }
  if (input.action === "remove") {
    await DB.prepare("DELETE FROM candidate_saved_vacancies WHERE user_id = ? AND vacancy_id = ?")
      .bind(userId, input.vacancyId).run();
    return json({ saved: false });
  }
  return json({ error: "Invalid account change." }, 400);
}
