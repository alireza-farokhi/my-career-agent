import { env } from "cloudflare:workers";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getCandidateProfile, getSavedVacancies } from "@/lib/candidate";
import { SiteHeader } from "../site-header";
import { CandidateDashboard } from "./candidate-dashboard";

export default async function DashboardPage() {
  const session = await getSession(new Headers(await headers()));
  if (!session) redirect("/sign-in");
  const { DB } = env as { DB: D1Database };
  const [profile, saved] = await Promise.all([
    getCandidateProfile(DB, session.user.id),
    getSavedVacancies(DB, session.user.id),
  ]);

  return (
    <div className="job-site">
      <SiteHeader signedIn />
      <main className="site-width dashboard-main">
        <CandidateDashboard profile={profile} initialSaved={saved} />
      </main>
    </div>
  );
}
