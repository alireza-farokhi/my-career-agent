import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { globSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";

const origin = "https://my-job-agent.test";
const vacancyId = "1234";
const room = `/agents/vacancy-chat-agent/${vacancyId}`;
const candidate = { experience: "Built production Kubernetes services.", skills: "Kubernetes", role: "Platform Engineer", markets: ["UK"] };
const build = resolve(".cloudflare/output/v1/workers/default");
const bundle = resolve(build, "bundle");
let worker;
let db;
let runtimeOptions;

before(async () => {
  const config = JSON.parse(await readFile(resolve(build, "worker.config.json"), "utf8"));
  const rateLimits = Object.fromEntries(Object.entries(config.env)
    .filter(([, binding]) => binding.type === "rate-limit")
    .map(([name, { namespace, simple }]) => [name, { namespace_id: namespace, simple }]));
  runtimeOptions = {
    name: config.name,
    modulesRoot: bundle,
    modules: ["index.js", ...globSync("**/*.js", { cwd: bundle }).filter((name) => name !== "index.js")]
      .map((name) => ({ type: "ESModule", path: resolve(bundle, name) })),
    compatibilityDate: config.compatibilityDate,
    compatibilityFlags: config.compatibilityFlags,
    d1Databases: ["DB"],
    durableObjects: { VacancyChatAgent: { className: "VacancyChatAgent", useSQLite: true } },
    workflows: { VACANCY_INGESTION: { name: "my-job-agent-vacancy-ingestion", className: "VacancyIngestionWorkflow" } },
    ratelimits: rateLimits,
    bindings: { BETTER_AUTH_SECRET: randomBytes(32).toString("hex"), BETTER_AUTH_URL: origin },
    outboundService: () => new Response("External calls are disabled in security tests.", { status: 503 }),
  };
  worker = new Miniflare(convertV4MiniflareOptions(runtimeOptions));
  db = await worker.getD1Database("DB");
  for (const file of globSync("migrations/*.sql").sort()) {
    const sql = await readFile(file, "utf8");
    await db.batch(sql.split(";").map((statement) => statement.trim()).filter(Boolean)
      .map((statement) => db.prepare(statement)));
  }
  const url = `https://remoteok.com/remote-jobs/${vacancyId}`;
  await db.prepare(`
    INSERT INTO vacancies (id, title, company, description, tags, location, markets, listing_url, apply_url, posted_at, in_latest_feed)
    VALUES (?, 'Platform Engineer', 'Example Systems', 'Operate Kubernetes.', '[]', 'UK', '["UK"]', ?, ?, '2026-12-01', 1)
  `).bind(vacancyId, url, url).run();
});

after(async () => { await worker?.dispose(); });

function request(path, options) {
  return worker.dispatchFetch(origin + path, options);
}

function jsonRequest(path, body, { method = "POST", headers = {} } = {}) {
  return request(path, {
    method, headers: { "content-type": "application/json", origin, ...headers }, body: JSON.stringify(body),
  });
}

async function signup(username, ip) {
  const password = randomBytes(24).toString("hex");
  const email = `${username}@example.test`;
  const response = await jsonRequest("/api/auth/sign-up/email", { name: username, email, password }, {
    headers: { "cf-connecting-ip": ip },
  });
  assert.equal(response.status, 200);
  const cookies = response.headers.getSetCookie();
  return { password, email, cookies, cookie: cookies.map((value) => value.split(";")[0]).join("; ") };
}

function candidateChange(cookie, body, headers) {
  return jsonRequest("/api/candidate", body, { method: "PUT", headers: { cookie, ...headers } });
}

test("requires a session for the dashboard, candidate API, and chat history", async () => {
  assert.equal((await request("/api/candidate")).status, 401);
  assert.equal((await candidateChange("", { action: "save", vacancyId })).status, 401);
  assert.equal((await request(`${room}/get-messages`)).status, 401);
  const dashboard = await request("/dashboard", { redirect: "manual" });
  assert.equal(dashboard.status, 307);
  assert.equal(new URL(dashboard.headers.get("location"), origin).pathname, "/sign-in");
});

test("stores a password hash, secures the session cookie, and revokes it on sign-out", async () => {
  const account = await signup("session-check", "192.0.2.1");
  const sessionCookie = account.cookies.find((value) => value.includes("session_token"));
  assert.ok(sessionCookie?.includes("Secure"));
  assert.ok(sessionCookie.includes("HttpOnly"));
  assert.match(sessionCookie, /SameSite=Lax/i);
  const passwordHash = await db.prepare('SELECT password FROM account JOIN "user" ON "user".id = account.userId WHERE email = ?')
    .bind(account.email).first("password");
  assert.ok(typeof passwordHash === "string" && passwordHash.length > 0 && passwordHash !== account.password);
  assert.equal((await request("/api/candidate", { headers: { cookie: account.cookie } })).status, 200);
  assert.equal((await jsonRequest("/api/auth/sign-out", {}, { headers: { cookie: account.cookie } })).status, 200);
  assert.equal((await request("/api/candidate", { headers: { cookie: account.cookie } })).status, 401);
});

test("isolates candidate profiles and saved vacancies, and rejects cross-origin changes", async () => {
  const owner = await signup("owner", "192.0.2.2");
  const other = await signup("other", "192.0.2.3");
  assert.equal((await candidateChange(owner.cookie, { ...candidate, action: "import", vacancyId })).status, 200);
  assert.equal((await candidateChange(owner.cookie, { action: "status", vacancyId, status: "applied" })).status, 200);
  assert.equal((await candidateChange(owner.cookie, { action: "remove", vacancyId }, { origin: "https://elsewhere.test" })).status, 403);
  assert.equal((await candidateChange(other.cookie, { action: "status", vacancyId, status: "saved" })).status, 404);
  assert.equal((await candidateChange(other.cookie, { action: "remove", vacancyId })).status, 200);
  const otherResponse = await request("/api/candidate", { headers: { cookie: other.cookie } });
  assert.deepEqual(await otherResponse.json(), { profile: null, saved: [] });
  const ownResponse = await request("/api/candidate", { headers: { cookie: owner.cookie } });
  assert.match(ownResponse.headers.get("cache-control"), /no-store/i);
  const own = await ownResponse.json();
  assert.equal(own.profile.role, candidate.role);
  assert.equal(own.saved[0].status, "applied");
});

test("requires the application's origin for authenticated chat upgrades", async () => {
  const { cookie } = await signup("chat-owner", "192.0.2.4");
  assert.equal((await request(room, { headers: { cookie, upgrade: "websocket" } })).status, 403);
  assert.equal((await request(room, { headers: { cookie, origin: "https://elsewhere.test", upgrade: "websocket" } })).status, 403);
  assert.equal((await request("/agents/vacancy-chat-agent/999999/get-messages", { headers: { cookie } })).status, 404);
  const response = await request(room, { headers: { cookie, origin, upgrade: "websocket" } });
  assert.equal(response.status, 101);
  response.webSocket.accept();
  response.webSocket.close();
});

test("throttles repeated failed sign-ins", async () => {
  const { email } = await signup("login-limit", "192.0.2.5");
  const attempt = () => jsonRequest("/api/auth/sign-in/email", { email, password: "incorrect-password" }, {
    headers: { "cf-connecting-ip": "192.0.2.6" },
  });
  for (let i = 0; i < 10; i++) assert.equal((await attempt()).status, 401);
  assert.equal((await attempt()).status, 429);
});

test("throttles repeated account creation from one client", async () => {
  const ip = "192.0.2.10";
  for (let i = 0; i < 5; i++) await signup(`signup-limit-${i}`, ip);
  const response = await jsonRequest("/api/auth/sign-up/email", {
    name: "Extra account", email: "signup-limit-extra@example.test", password: randomBytes(24).toString("hex"),
  }, { headers: { "cf-connecting-ip": ip } });
  assert.equal(response.status, 429);
  assert.equal(await db.prepare('SELECT id FROM "user" WHERE email = ?').bind("signup-limit-extra@example.test").first(), null);
});

test("limits repeated anonymous upload and matching requests independently", async () => {
  const headers = { "cf-connecting-ip": "192.0.2.7" };
  const upload = () => request("/api/cv/extract", { method: "POST", headers });
  const match = () => jsonRequest("/api/matches", { ...candidate, markets: ["Canada"] }, { headers });
  for (let i = 0; i < 5; i++) assert.equal((await upload()).status, 415);
  assert.equal((await upload()).status, 429);
  for (let i = 0; i < 5; i++) assert.equal((await match()).status, 200);
  assert.equal((await match()).status, 429);
});

test("rejects oversized matching and profile request bodies", async () => {
  const body = { ...candidate, experience: "x".repeat(256_001) };
  assert.equal((await jsonRequest("/api/matches", body, { headers: { "cf-connecting-ip": "192.0.2.8" } })).status, 413);
  const { cookie } = await signup("body-limit", "192.0.2.9");
  assert.equal((await candidateChange(cookie, { ...body, action: "profile" })).status, 413);
});

test("gates signup, CV extraction and matching with Turnstile when configured", async () => {
  const redeemed = new Set();
  let checks = 0;
  await worker.setOptions(convertV4MiniflareOptions({
    ...runtimeOptions,
    bindings: { ...runtimeOptions.bindings, TURNSTILE_SITE_KEY: "test-site", TURNSTILE_SECRET: "test-secret" },
    outboundService: async (verification) => {
      assert.equal(verification.url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
      assert.equal(verification.method, "POST");
      checks++;
      const token = new URLSearchParams(await verification.text()).get("response");
      if (token === "unavailable") return new Response(null, { status: 503 });
      if (token === "expired" || redeemed.has(token)) return Response.json({ success: false });
      redeemed.add(token);
      return Response.json({
        success: true, action: token === "wrong-action" ? "match" : "cv_upload",
        hostname: token === "wrong-host" ? "elsewhere.test" : new URL(origin).hostname,
      });
    },
  }));
  assert.equal((await jsonRequest("/api/auth/sign-up/email", {})).status, 403);
  assert.equal((await jsonRequest("/api/matches", candidate)).status, 403);
  const upload = (token, ip) => request("/api/cv/extract", {
    method: "POST",
    headers: { "cf-connecting-ip": ip, ...(token && { "x-turnstile-token": token }) },
  });
  assert.equal((await upload(null, "192.0.2.30")).status, 403);
  assert.equal(checks, 0);
  assert.equal((await upload("wrong-action", "192.0.2.30")).status, 403);
  assert.equal((await upload("wrong-host", "192.0.2.30")).status, 403);
  assert.equal((await upload("expired", "192.0.2.30")).status, 403);
  assert.equal((await upload("unavailable", "192.0.2.30")).status, 503);
  assert.equal((await upload("valid", "192.0.2.31")).status, 415);
  assert.equal((await upload("valid", "192.0.2.31")).status, 403);
});
