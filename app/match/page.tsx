import Link from "next/link";
import { SiteHeader } from "../site-header";
import { MatchOnboarding } from "./match-onboarding";

export default function MatchPage() {
  return (
    <div className="job-site">
      <SiteHeader />
      <main className="site-width onboarding-main">
        <Link href="/" className="text-link">‹ Home</Link>
        <MatchOnboarding />
      </main>
    </div>
  );
}
