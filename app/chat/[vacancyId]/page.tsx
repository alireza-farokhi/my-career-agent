import Link from "next/link";
import { env } from "cloudflare:workers";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getSession } from "@/lib/auth";
import { isVacancyId } from "@/lib/agents/chat-scope";
import { getChatVacancy } from "@/lib/agents/vacancy-context";
import { getCandidateProfile } from "@/lib/candidate";
import { SiteHeader } from "../../site-header";
import { VacancyChat } from "./vacancy-chat";

export default async function VacancyChatPage({
  params,
}: {
  params: Promise<{ vacancyId: string }>;
}) {
  const { vacancyId } = await params;
  if (!isVacancyId(vacancyId)) notFound();

  const session = await getSession(new Headers(await headers()));
  const { DB } = env as { DB: D1Database };
  const vacancy = session ? await getChatVacancy(DB, vacancyId) : null;
  if (session && !vacancy) notFound();
  const profile = session ? await getCandidateProfile(DB, session.user.id) : null;

  return (
    <div className="job-site">
      <SiteHeader />
      <main className="site-width onboarding-main">
        <Link href="/dashboard" className="text-link">‹ Dashboard</Link>
        <section className="onboarding-card">
          <p className="chat-identity">Career Roadmap Agent</p>
          <h1>{vacancy?.title ?? "Vacancy chat"}</h1>
          {session && vacancy ? (
            <>
              <p className="onboarding-intro">
                {vacancy.company}{vacancy.location ? ` · ${vacancy.location}` : ""}
                {!vacancy.inLatestFeed && " · No longer in the latest feed"}
              </p>
              <a className="text-link" href={vacancy.listingUrl} target="_blank" rel="noopener">View listing on Remote OK ↗</a>
              {!profile && <p className="onboarding-intro">The agent can see this vacancy. <Link className="text-link" href="/dashboard">Add your profile</Link> to get answers grounded in your experience.</p>}
              <Suspense fallback={<p className="mt-6" role="status">Opening conversation…</p>}>
                <VacancyChat key={`${session.user.id}/${vacancyId}`} vacancyId={vacancyId} />
              </Suspense>
            </>
          ) : (
            <Link href="/sign-in" className="job-button mt-6">Sign in to open this conversation</Link>
          )}
        </section>
      </main>
    </div>
  );
}
