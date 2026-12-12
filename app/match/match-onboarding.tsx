"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { uploadCv } from "@/lib/cv-client";
import { profileForMatching, type CvProfile } from "@/lib/cv-profile";
import { MatchResults, type MatchResult } from "./match-results";
import { useTurnstile } from "../turnstile-challenge";

const markets = ["UK", "Europe", "US", "Canada"];
const storageKey = "my-job-agent.guest-profile";
const resultsKey = "my-job-agent.guest-results";
const emptyDraft = { experience: "", skills: "", role: "", markets: [] as string[], source: "manual" as "manual" | "pdf", cvProfile: null as CvProfile | null };
type Draft = typeof emptyDraft;

function readDraft(): Draft {
  try {
    const stored = window.sessionStorage.getItem(storageKey);
    return stored ? { ...emptyDraft, ...JSON.parse(stored) } : emptyDraft;
  } catch {
    return emptyDraft;
  }
}

function readMatches(): MatchResult[] | null {
  try {
    const stored = window.sessionStorage.getItem(resultsKey);
    const matches = stored ? JSON.parse(stored) : null;
    return Array.isArray(matches) ? matches : null;
  } catch {
    return null;
  }
}

const subscribeToHydration = () => () => {};
const getBrowserSnapshot = () => true;
const getServerSnapshot = () => false;

export function MatchOnboarding() {
  const hydrated = useSyncExternalStore(subscribeToHydration, getBrowserSnapshot, getServerSnapshot);

  return hydrated ? <OnboardingForm /> : <div className="onboarding-card" role="status">Opening your profile…</div>;
}

function OnboardingForm() {
  const [draft, setDraft] = useState(readDraft);
  const [matches, setMatches] = useState(readMatches);
  const [step, setStep] = useState<"profile" | "preferences" | "matching" | "results">(
    matches ? "results" : draft.experience && new URLSearchParams(window.location.search).has("refresh") ? "preferences" : "profile",
  );
  const [entry, setEntry] = useState<"upload" | "manual">(draft.experience && draft.source === "manual" ? "manual" : "upload");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadVerification = useTurnstile(step === "profile" && entry === "upload" ? "cv_upload" : null);
  const matchVerification = useTurnstile(step === "preferences" ? "match" : null);

  function updateDraft(next: Draft) {
    setDraft(next);
    setMatches(null);
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(next));
      window.sessionStorage.removeItem(resultsKey);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  async function upload(file: File) {
    if (uploadVerification.waiting) return;
    setError("");
    setUploading(true);
    try {
      const cvProfile = await uploadCv(file, uploadVerification.token);
      updateDraft({ ...draft, source: "pdf", cvProfile, ...profileForMatching(cvProfile) });
      setStep("preferences");
    } catch (error) {
      setError(error instanceof Error && error.name !== "TimeoutError"
        ? error.message : "Building your profile took too long. Try again or enter your experience manually.");
    } finally {
      uploadVerification.reset();
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function saveManualProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.experience.trim() || !draft.skills.trim()) {
      setError("Add your skills and a brief summary of your experience.");
      return;
    }
    setError("");
    setStep("preferences");
  }

  async function findMatches(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (matchVerification.waiting) return;
    if (!draft.role.trim() || !draft.markets.length) {
      setError("Enter a target role and select at least one hiring market.");
      return;
    }
    setError("");
    setStep("matching");
    try {
      const response = await fetch("/api/matches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(matchVerification.token ? { "X-Turnstile-Token": matchVerification.token } : {}),
        },
        body: JSON.stringify({ experience: draft.experience, skills: draft.skills, role: draft.role, markets: draft.markets }),
        signal: AbortSignal.timeout(60_000),
      });
      const result = await response.json() as { matches?: MatchResult[]; error?: { message?: string } };
      if (!response.ok || !Array.isArray(result.matches)) {
        setError(result.error?.message || "We couldn’t find matches right now. Try again.");
        setStep("preferences");
        return;
      }
      setMatches(result.matches);
      try {
        window.sessionStorage.setItem(resultsKey, JSON.stringify(result.matches));
      } catch {
        setStorageError(true);
      }
      setStep("results");
    } catch (error) {
      setError(error instanceof DOMException && error.name === "TimeoutError"
        ? "Matching took longer than expected. Try again."
        : "Matching didn’t finish. Try again.");
      setStep("preferences");
    } finally {
      matchVerification.reset();
    }
  }

  return (
    <section className="onboarding-card" data-step={step}>
      <ol className="onboarding-steps" aria-label="Profile setup">
        <li aria-current={step === "profile" ? "step" : undefined}>1. Profile</li>
        <li aria-current={step === "preferences" ? "step" : undefined}>2. Preferences</li>
        <li aria-current={step === "matching" || step === "results" ? "step" : undefined}>3. Matches</li>
      </ol>
      <div className="onboarding-panel" key={step}>
      {step === "profile" && (
        <>
          <h1>Start with your experience.</h1>
          <p className="onboarding-intro">Upload your CV or tell us a little about the work you’ve done.</p>
          {entry === "upload" ? (
            <>
              <div className="upload-area">
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  ref={fileInput}
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void upload(file);
                  }}
                />
                <div className="upload-icon" aria-hidden="true">↑</div>
                <h2>{uploading ? "Reading your CV" : "Upload a CV"}</h2>
                <p role="status">{uploading ? "We’re turning your work history, skills and education into a profile." : "Text-based PDF, up to 5 MB and 20 pages."}</p>
                {uploadVerification.challenge}
                <button type="button" className="job-button" disabled={uploading || uploadVerification.waiting} onClick={() => fileInput.current?.click()}>
                  {uploading ? "Reading PDF…" : "Choose a PDF"}
                </button>
                <small>We discard the PDF after processing.</small>
              </div>
              {draft.source === "pdf" && draft.experience && (
                <button type="button" className="text-link" disabled={uploading} onClick={() => { setError(""); setStep("preferences"); }}>
                  Continue with my uploaded CV
                </button>
              )}
              <button type="button" className="text-link" disabled={uploading} onClick={() => {
                setError("");
                if (draft.source === "pdf") updateDraft({ ...draft, source: "manual", experience: "", skills: "", cvProfile: null });
                setEntry("manual");
              }}>Enter my experience manually</button>
            </>
          ) : (
            <form className="onboarding-form" onSubmit={saveManualProfile}>
              <label>Skills<input value={draft.skills} onChange={(event) => updateDraft({ ...draft, skills: event.target.value })} placeholder="For example, TypeScript, SQL, or Kubernetes" maxLength={500} required /></label>
              <label>Relevant experience<textarea value={draft.experience} onChange={(event) => updateDraft({ ...draft, experience: event.target.value })} placeholder="Describe the work you’ve done and projects you’re proud of." rows={5} maxLength={3000} required /></label>
              <div className="form-actions">
                <button type="submit" className="job-button">Continue</button>
                <button type="button" className="text-link" onClick={() => { setError(""); setEntry("upload"); }}>Upload a CV instead</button>
              </div>
            </form>
          )}
        </>
      )}
      {step === "preferences" && (
        <>
          <h1>What are you looking for?</h1>
          <p className="onboarding-intro">Choose your target role and the markets you’re eligible to work in.</p>
          <form className="onboarding-form" onSubmit={findMatches}>
            <label>Target role<input value={draft.role} onChange={(event) => updateDraft({ ...draft, role: event.target.value })} placeholder="For example, Platform Engineer" maxLength={100} required /></label>
            <fieldset>
              <legend>Hiring markets</legend>
              <div className="market-options">
                {markets.map((market) => (
                  <label key={market}><input type="checkbox" checked={draft.markets.includes(market)} onChange={(event) => updateDraft({
                    ...draft,
                    markets: event.target.checked ? [...draft.markets, market] : draft.markets.filter((selected) => selected !== market),
                  })} />{market}</label>
                ))}
              </div>
              <p>Worldwide vacancies are included automatically.</p>
            </fieldset>
            {matchVerification.challenge}
            <div className="form-actions">
              <button type="submit" className="job-button" disabled={matchVerification.waiting}>Find my matches</button>
              <button type="button" className="text-link" onClick={() => { setError(""); setStep("profile"); }}>Back to profile</button>
            </div>
          </form>
        </>
      )}
      {step === "matching" && (
        <div className="match-waiting">
          <div role="status">
            <span className="match-pulse" aria-hidden="true"><i /><i /><i /></span>
            <h1>Finding your matches.</h1>
            <p className="onboarding-intro">We’re checking Remote OK vacancies against your experience and hiring markets.</p>
          </div>
          <aside className="waiting-benefits" aria-labelledby="waiting-benefits-title">
            <h2 id="waiting-benefits-title">Meet your Career Roadmap Agent.</h2>
            <p className="waiting-benefit-intro">Sign in to give your AI agent a vacancy to work through with you.</p>
            <ul className="waiting-benefit-cards">
              <li>
                <span className="waiting-benefit-check" aria-hidden="true" />
                <div><h3>Look closer at the match</h3><p>Ask how your experience maps to the role and which requirements deserve a closer look.</p></div>
              </li>
              <li>
                <span className="waiting-benefit-check" aria-hidden="true" />
                <div><h3>Find your application angle</h3><p>Have the agent turn relevant projects into talking points and suggest what to prepare.</p></div>
              </li>
              <li>
                <span className="waiting-benefit-check" aria-hidden="true" />
                <div><h3>Build toward the role</h3><p>Ask for a plan to close a skill gap, then return to the conversation to refine it.</p></div>
              </li>
            </ul>
            <p className="waiting-benefit-note">You can see your first matches before deciding to sign up.</p>
          </aside>
        </div>
      )}
      {step === "results" && matches && <MatchResults matches={matches} profile={draft} onEdit={() => setStep("preferences")} />}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {storageError && <p className="form-error" role="status">Your browser couldn’t keep a draft. Leave this tab open to keep your progress.</p>}
    </section>
  );
}
