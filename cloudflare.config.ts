import { bindings, defineConfig, defineWorker, exports, triggers } from "cf/config";

export default defineConfig(({ mode }) => ({
  worker: defineWorker({
    name: "my-job-agent",
    entrypoint: "./worker.ts",
    workersDev: true,
    previewUrls: false,
    triggers: [triggers.scheduled({ schedule: "0 */6 * * *" })],
    exports: {
      VacancyChatAgent: exports.durableObject({ storage: "sqlite" }),
      VacancyIngestionWorkflow: exports.workflow({
        name: "my-job-agent-vacancy-ingestion",
        concurrency: { limit: 1 },
      }),
    },
    compatibilityDate: "2026-12-11",
    compatibilityFlags: ["nodejs_compat"],
    observability: { enabled: true, traces: { enabled: true } },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({
        name: "my-job-agent",
        id: mode === "development"
          ? "48adce23-3cf4-4ae6-bfd1-4ac1d66f70bb"
          : process.env.D1_DATABASE_ID,
      }),
      VacancyChatAgent: bindings.durableObject({ worker: "my-job-agent", exportName: "VacancyChatAgent" }),
      CV_UPLOAD_LIMIT: bindings.rateLimit({ namespace: "1001", simple: { limit: 5, period: 60 } }),
      MATCH_LIMIT: bindings.rateLimit({ namespace: "1002", simple: { limit: 5, period: 60 } }),
      SIGNUP_CHALLENGE_LIMIT: bindings.rateLimit({ namespace: "1003", simple: { limit: 10, period: 60 } }),
      VACANCY_INGESTION: bindings.workflow({
        name: "my-job-agent-vacancy-ingestion",
        worker: "my-job-agent",
        exportName: "VacancyIngestionWorkflow",
      }),
      AI: bindings.ai({ dev: { remote: true } }),
      BETTER_AUTH_SECRET: bindings.secret(),
      // The Vite plugin loads local environment values for declared bindings.
      BETTER_AUTH_URL: bindings.secret(),
      ...(process.env.TURNSTILE_SITE_KEY && {
        TURNSTILE_SITE_KEY: bindings.text(process.env.TURNSTILE_SITE_KEY),
        TURNSTILE_SECRET: bindings.secret(),
      }),
    },
  }),
}));
