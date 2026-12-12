# Security checks

Run `npm run test:security` from the repository root. The production build runs under Miniflare with temporary D1, Durable Objects, test accounts, and outbound requests disabled.

The suite checks session requirements, password hashing, HTTPS cookie flags, session revocation, account isolation, cross-origin state changes and chat upgrades, signup and sign-in throttles, independent upload and match quotas, and request size limits.

## Verify on a Cloudflare preview before public release

| Control | Acceptance check | Status |
|---|---|---|
| Deployment IAM | Review the build token in Workers Builds. Confirm it targets the intended account and can deploy the Worker and apply its D1 migrations. Use a separate preview environment and verify the preview build does not touch production D1. | Requires access to the Cloudflare configuration. |
| Bot challenge | Protect signup and expensive guest endpoints with a server-validated challenge. Test missing, invalid, expired, and reused tokens and mismatched actions or hostnames. Verify a rejected challenge never starts PDF extraction or inference. | Local tests simulate Siteverify. A deployed browser session with a real widget still needs verification. |
| Edge throttles | Confirm HTTP 429 responses at the deployed hostname and inspect rate-limit telemetry. Check whether abuse across multiple client addresses or locations needs additional limits. | Local request throttles are tested. Production enforcement has not been exercised. |
| Hosted sessions | Verify the production hostname issues secure cookies and that sign-out revokes an existing session on the next protected request. | Verified in the HTTPS local harness. |

References

- [Cloudflare Workers Builds token configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#api-token)
- [Turnstile server-side validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
- [Workers Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
