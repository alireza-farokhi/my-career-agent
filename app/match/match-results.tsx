import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { authClient } from "@/lib/auth-client";
import { changeCandidate } from "@/lib/candidate-client";
import type { CvProfile } from "@/lib/cv-profile";
import { AccountForm } from "../account-form";

export type MatchResult = {
  id: string;
  title: string;
  company: string;
  score: number;
  evidence: string[];
  group: "target" | "adjacent";
  markets: string[];
  url: string;
  applyUrl: string;
};

function comparableLink(value: string) {
  try {
    const url = new URL(value);
    if (url.hostname === "www.remoteok.com") url.hostname = "remoteok.com";
    url.hash = "";
    url.pathname = url.pathname.replace(/\/+$/, "") || "/";
    for (const key of [...url.searchParams.keys()]) {
      if (key.toLowerCase().startsWith("utm_")) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    return url.href;
  } catch {
    return value;
  }
}

function MatchLinks({ match }: { match: MatchResult }) {
  const sameDestination =
    comparableLink(match.url) === comparableLink(match.applyUrl);

  return (
    <div className="result-links">
      <a
        className="result-apply"
        href={sameDestination ? match.url : match.applyUrl}
        target="_blank"
        rel="noopener"
      >
        {sameDestination ? "View & apply on Remote OK" : "Apply for this role"}{" "}
        <span aria-hidden="true">↗</span>
      </a>
      {!sameDestination && (
        <a
          className="result-source"
          href={match.url}
          target="_blank"
          rel="noopener"
        >
          Listing on Remote OK
        </a>
      )}
    </div>
  );
}

function MatchEvidence({ evidence }: { evidence: string[] }) {
  return (
    <ul className="result-evidence">
      {evidence.map((point) => (
        <li key={point}>{point}</li>
      ))}
    </ul>
  );
}

export function MatchResults({
  matches,
  profile,
  onEdit,
}: {
  matches: MatchResult[];
  profile: {
    experience: string;
    skills: string;
    role: string;
    markets: string[];
    cvProfile: CvProfile | null;
  };
  onEdit: () => void;
}) {
  const [top, ...remaining] = matches;
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const dialog = useRef<HTMLDialogElement>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [creating, setCreating] = useState(true);
  const [saved, setSaved] = useState<string[]>([]);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [selectedMatch, setSelectedMatch] = useState<MatchResult | null>(null);
  const [handoff, setHandoff] = useState<"saving" | "opening" | "failed" | null>(null);
  const userId = session?.user.id;

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    void fetch("/api/candidate", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json()) as { saved: { id: string }[] };
        setSaved(data.saved.map(({ id }) => id));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [userId]);

  function openSignup(match: MatchResult | null = null) {
    setSelectedMatch(match);
    setHandoff(null);
    setCreating(true);
    setFormOpen(true);
    dialog.current?.showModal();
  }

  async function saveVacancy(vacancyId: string) {
    setError("");
    setSaving(vacancyId);
    try {
      await changeCandidate({ action: "save", vacancyId });
      setSaved((previous) => [...new Set([...previous, vacancyId])]);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not save the vacancy.",
      );
    } finally {
      setSaving(null);
    }
  }

  async function finishAuthentication() {
    setHandoff("saving");
    try {
      await changeCandidate({ action: "import", ...profile, vacancyId: selectedMatch?.id });
    } catch {
      setHandoff("failed");
      return;
    }
    setHandoff("opening");
    router.push(selectedMatch ? `/dashboard/chat/${encodeURIComponent(selectedMatch.id)}` : "/dashboard");
  }

  function saveAction(match: MatchResult) {
    const vacancyId = match.id;
    if (userId && saved.includes(vacancyId))
      return (
        <Link href="/dashboard" className="result-source">
          Saved · View shortlist
        </Link>
      );
    return (
      <button
        type="button"
        className="result-apply"
        disabled={saving !== null}
        onClick={() => {
          if (userId) void saveVacancy(vacancyId);
          else openSignup(match);
        }}
      >
        {saving === vacancyId ? "Saving…" : "Save vacancy"}
      </button>
    );
  }

  if (!top) {
    return (
      <div className="empty-results">
        <h1>No eligible matches found.</h1>
        <p className="onboarding-intro">
          Try another target role or expand the hiring markets you’re eligible
          to work in.
        </p>
        <button type="button" className="job-button" onClick={onEdit}>
          Refine my search
        </button>
      </div>
    );
  }

  return (
    <div className="match-reveal">
      <header className="result-header">
        <div>
          <h1>Your remote matches.</h1>
          <p className="onboarding-intro">
            {matches.length} {matches.length === 1 ? "role" : "roles"} for your{" "}
            {profile.role} search.
          </p>
        </div>
        <div className="form-actions">
          <button type="button" className="result-edit" onClick={onEdit}>
            Refine my search
          </button>
          {userId && (
            <Link href="/dashboard" className="text-link">
              My dashboard
            </Link>
          )}
        </div>
      </header>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <article className="result-feature" aria-labelledby="top-match-title">
        <div className="result-feature-copy">
          <p className="result-feature-label">
            Top match <span />{" "}
            {top.group === "target" ? "Target role" : "Adjacent role"}
          </p>
          <h2 id="top-match-title">{top.title}</h2>
          <p className="result-feature-company">
            {top.company} <span /> {top.markets.join(", ")}
          </p>
          <div className="result-feature-evidence">
            <h3>Why it fits</h3>
            <MatchEvidence evidence={top.evidence} />
          </div>
          <div className="result-next-actions">
            {session ? (
              <Link
                className="job-button"
                href={`/dashboard/chat/${encodeURIComponent(top.id)}`}
              >
                Talk to the Career Roadmap Agent
              </Link>
            ) : (
              <button
                type="button"
                className="job-button"
                onClick={() => openSignup(top)}
              >
                Check with your Career Agent
              </button>
            )}
            {saveAction(top)}
            <MatchLinks match={top} />
          </div>
        </div>
        <div className="result-score-block">
          <div
            className="result-score-ring"
            style={{ "--match-score": `${top.score}%` } as CSSProperties}
          >
            <div className="result-score-inner">
              <strong>{top.score}</strong>
              <span>out of 100</span>
            </div>
          </div>
          <p>Match score</p>
        </div>
      </article>

      {remaining.length > 0 && (
        <section className="more-matches" aria-labelledby="more-matches-title">
          <h2 id="more-matches-title">More roles to explore</h2>
          <ol className="live-match-list" start={2}>
            {remaining.map((match) => (
              <li key={match.id}>
                <header>
                  <div>
                    <p className="live-match-group">
                      {match.group === "target"
                        ? "Target role"
                        : "Adjacent role"}
                    </p>
                    <h3>{match.title}</h3>
                    <p>
                      {match.company} · {match.markets.join(", ")}
                    </p>
                  </div>
                  <span
                    className="match-score"
                    aria-label={`Match score ${match.score} out of 100`}
                  >
                    {match.score}
                    <small>/100</small>
                  </span>
                </header>
                <MatchEvidence evidence={match.evidence} />
                <div className="form-actions">
                  {saveAction(match)}
                  {userId ? (
                    <Link
                      className="result-apply"
                      href={`/dashboard/chat/${encodeURIComponent(match.id)}`}
                    >
                      Discuss role
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="result-apply"
                      onClick={() => openSignup(match)}
                    >
                      Discuss role
                    </button>
                  )}
                </div>
                <MatchLinks match={match} />
              </li>
            ))}
          </ol>
          {!userId && <div>
            <button
              type="button"
              className="job-button"
              onClick={() => openSignup()}
            >
              Sign up and check more jobs
            </button>
          </div>}
        </section>
      )}
      <dialog
        ref={dialog}
        className="account-dialog"
        aria-labelledby="match-account-title"
        onClose={() => setFormOpen(false)}
        onCancel={(event) => {
          if (handoff === "saving" || handoff === "opening") event.preventDefault();
        }}
      >
        <button
          type="button"
          className="account-dialog-close"
          aria-label="Close account dialog"
          disabled={handoff === "saving" || handoff === "opening"}
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
        <h2 id="match-account-title">
          {handoff ? "You’re signed in" : creating ? "Create an account" : "Sign in"}
        </h2>
        <p className="onboarding-intro">
          {selectedMatch
            ? `We’ll save your profile and ${selectedMatch.title}, then open the Career Agent for this role.`
            : "We’ll save your profile so you can pick up from your dashboard."}
        </p>
        {handoff ? (
          <div className="account-handoff">
            {handoff === "failed" ? (
              <>
                <p role="alert">We couldn’t save your details. Try again to continue.</p>
                <button type="button" className="job-button" onClick={() => void finishAuthentication()}>Try again</button>
              </>
            ) : (
              <p role="status">
                {handoff === "saving"
                  ? selectedMatch ? "Saving your profile and vacancy…" : "Saving your profile…"
                  : selectedMatch ? "Opening your Career Agent…" : "Opening your dashboard…"}
              </p>
            )}
          </div>
        ) : formOpen && (
          <AccountForm
            startWithSignup
            onModeChange={setCreating}
            onAuthenticated={finishAuthentication}
          />
        )}
      </dialog>
    </div>
  );
}
