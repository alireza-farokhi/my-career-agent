# My Job Agent MVP implementation plan

## Product goal

Help remote tech job seekers discover eligible vacancies, understand why they fit, and decide whether to apply, save a role, or build a plan to close a skill gap. The MVP is a public application deployed on Cloudflare Workers.

## Candidate journey

1. **Start from the landing page.** Make a text-based PDF upload the primary option and offer a lightweight manual profile with skills and a short experience summary. Show the supported format and file size limit before upload. Ask for a target role and one or more hiring markets from UK, Europe, US, and Canada. Include worldwide vacancies.
2. **Show processing progress.** A waiting screen reflects CV extraction and ranking progress. Offer manual entry if PDF extraction fails and keep the candidate's preferences. Signal when results are ready.
3. **Show up to five matches before registration.** Lead with up to three direct role matches, then show adjacent roles. Use eligible adjacent roles to fill missing direct-match slots. Show fewer when eligible vacancies run out. Each result shows a score, supporting evidence, market eligibility, and an external application link with Remote OK attribution.
4. **Let guests refine.** Guests can edit their profile and preferences, rerun matching, or follow the external application link. Keep guest state in React and sessionStorage for same-tab refresh recovery. Candidate profile and match results stay out of persistent backend storage until signup.
5. **Offer signup at the point of value.** Explain that an account saves vacancies and unlocks vacancy-specific guidance and roadmaps. Email/password signup requires no email verification. After signup, import the profile and preferences and resume the chosen action.
6. **Support return visits.** The dashboard shows editable profile and preferences, the latest successful match run, saved vacancies, and roadmaps. Candidates refresh matches manually and set application status themselves. Saved vacancies that disappear from the feed retain their status and show **No longer in the latest feed**.

The Career Roadmap Agent explains fit, prepares evidence-backed talking points and an application checklist, and proposes structured upskilling steps. Each candidate can save one editable roadmap per vacancy, edit and complete steps, and review proposed revisions before accepting them. Both typed requests and the **Find learning resources** action start background research. The conversation shows progress, returns cited suggestions, and lets the candidate add selected resources to the plan.

Employer posting, in-app application submission, the Interview Agent, the standalone CV and Cover Letter Enhancer, and email-based password recovery are outside the initial release.

## Architecture decisions

| Area | MVP design |
|---|---|
| Web and deployment | Next.js scaffold with vinext on Cloudflare Workers. GitHub integration deploys after merge to main. Pin a Node release supported by the deployment toolchain. |
| Authentication | Better Auth with D1 for account and session persistence. Rate-limit signup and sign-in. Verify account ownership on profile, roadmap, and agent routes. |
| PDF processing | Validate and parse bounded text-based PDFs in a Worker, generate the editable profile, and discard the uploaded PDF after processing. Keep raw PDFs out of durable storage and logs. |
| Vacancy ingestion | A scheduled Worker runs a Workflow to fetch and normalize Remote OK listings. Upsert by source ID, publish only after a successful refresh, and retain the previous catalogue on failure. Carry original listing and application links. |
| Matching | Filter by confirmed market eligibility first. Use job titles and tags to retrieve a bounded shortlist, with model-suggested adjacent roles where needed. Use Llama 3.3 on Workers AI to rerank within each group. Validate vacancy IDs and structured output before returning results. |
| Chat and memory | Agents SDK with a Durable Object per candidate and vacancy for conversation history and streamed replies. D1 holds application records, saved roadmaps, and step progress. |
| Research | A Workflow searches and checks resources in the background. The originating agent tracks progress and completion. Limit search work, retry transient failures, and keep results available on return. |
| Guest availability | Validate Turnstile server-side, rate-limit expensive endpoints, and bound upload and inference work. Keep guest inputs and outputs out of durable workflow state and telemetry. |

## Delivery milestones and acceptance

1. **Deployed foundation.** Deploy the vinext scaffold from GitHub to the Cloudflare hostname. Verify Better Auth signup, sign-in, and session persistence with D1. Run representative PDF extraction in the Worker runtime. Verify an authenticated Llama 3.3 reply arrives incrementally and resumes after reconnect. The local scaffold already built and passed HTTP checks. These deployed integrations remain open.
2. **Guest onboarding and matching.** Verify both CV entry paths, stage updates, profile refinement, market filtering, adjacent-role fill, external application links, and same-tab recovery. Confirm rejected uploads, invalid model responses, and rate limits produce recoverable UI states. Verify that the backend persists neither the guest profile nor the raw PDF.
3. **Candidate accounts and dashboard.** Verify signup imports the guest profile and resumes the chosen action. Verify saved vacancies and manually set application status survive sign-out, return visits, and removal from the latest feed. A failed manual refresh leaves the last successful matches available.
4. **Career Roadmap Agent.** Verify saved chat history, application guidance, schema-validated roadmap proposals, edits and progress, and one roadmap per candidate and vacancy. Trigger research by text and by button, leave the conversation, return to its status or results, and add a cited resource to the plan.
5. **Public release verification.** Exercise the deployed candidate journey, concurrent or repeated submissions, feed outages, sparse results, research retries, and account data isolation. Confirm logs and traces exclude CV text and private chat content.

## Resolve during the first milestone

- Choose and measure a Workers-compatible PDF parser, then set the public upload limit based on representative files.
- Verify Better Auth, D1, and Agents SDK compatibility with the pinned vinext and Node versions. Compare OpenNext only if a required integration has a blocking incompatibility.
- Measure Llama 3.3 schema validity, reranking quality, and streaming behavior. Choose the research provider and set usage limits before enabling public research.
- Set ingestion cadence, guest throttles, and workflow retry budgets after measuring the deployed paths.

## References

- [Cloudflare Next.js deployment](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/)
- [Llama 3.3 on Workers AI](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/)
- [Workers AI JSON Mode](https://developers.cloudflare.com/workers-ai/features/json-mode/)
- [Cloudflare Agents and Workflows](https://developers.cloudflare.com/agents/agent-class/run-workflows/)
- [Remote OK feed guidance](https://remoteok.com/faq)
