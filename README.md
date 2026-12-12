# My Job Agent

My Job Agent helps remote tech job seekers find eligible vacancies and prepare for their next role. The [implementation plan](docs/implementation-plan.md) covers the MVP scope and milestones.

## Development

Use the Node version in `.nvmrc`, then install dependencies and start the local Worker.

```sh
npm ci
npm run db:migrate:local
npm run dev
```

The app uses vinext and Cloudflare's Vite plugin. Open the localhost URL printed at startup.

- `npm run db:migrate:local` applies the checked-in SQL migrations to the D1 database used by `npm run dev`. The development database ID and script target must match.
- In the gitignored `.dev.vars` file, set `BETTER_AUTH_URL` to the app's exact origin and `BETTER_AUTH_SECRET` to a randomly generated value. Restart the dev server after editing the file. The Cloudflare Vite plugin uses `.dev.vars` when both it and `.env` exist. For deployment, configure both values as Worker secret bindings.
- The `AI` binding uses remote Workers AI when running locally. Live inference requires a connected Cloudflare account.

To try live matching locally, run the D1 migrations, then open `/cdn-cgi/local/explorer` on the development server. Under Workflows, run `my-job-agent-vacancy-ingestion` and wait for it to complete. Return to the app and select **Find my matches**. On the deployed Worker, the catalogue refreshes every six hours.

```sh
npm run lint
npx tsc --noEmit
npm run build
npm run start
```

## Deployment

In Cloudflare Workers Builds, set the production branch to `main`, the build command to `npm run build`, and the deploy command to `npm run deploy`. Set `D1_DATABASE_ID` in the production build environment to the UUID of the provisioned production D1 database. The deploy command applies pending migrations to that database before releasing the Worker. The deployed Worker binds the same database as `DB`. A migration failure stops deployment.

Configure the auth bindings for the hosted Worker. Preview deployments need their own database and deploy configuration before enabling previews.

Set `TURNSTILE_SITE_KEY` as a build variable and `TURNSTILE_SECRET` as a Worker runtime secret. The site key enables verification for account creation, CV uploads, and match requests. Register the deployed hostname on the Turnstile widget and use that same origin for `BETTER_AUTH_URL`. The production deploy command stops before running migrations if the site key is absent.

For local development without Turnstile, leave `TURNSTILE_SITE_KEY` unset. To exercise a widget locally, start Vite with a site key registered for the local hostname and put its corresponding secret in the gitignored `.dev.vars` file.

## Security checks

Run `npm run test:security` to build and test the Worker with isolated local D1 and Durable Objects. The suite uses generated test credentials and denies outbound requests. See the [deployment security checks](docs/security-checks.md) for controls that require a Cloudflare environment.
