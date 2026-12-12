"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { changeCandidate } from "@/lib/candidate-client";
import type { CandidateProfile, SavedVacancy } from "@/lib/candidate";
import { uploadCv } from "@/lib/cv-client";
import { profileForMatching } from "@/lib/cv-profile";
import { CvProfileEditor } from "./cv-profile-editor";
import { useTurnstile } from "../turnstile-challenge";

const markets = ["UK", "Europe", "US", "Canada"] as const;
const emptyProfile: CandidateProfile = { experience: "", skills: "", role: "", markets: [], cvProfile: null };

export function CandidateDashboard({ profile, initialSaved }: { profile: CandidateProfile | null; initialSaved: SavedVacancy[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState(profile ?? emptyProfile);
  const [savedProfile, setSavedProfile] = useState(profile);
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const cvUpload = useRef<HTMLInputElement>(null);
  const verification = useTurnstile("cv_upload");

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("profile");
    setNotice("");
    setError("");
    try {
      const updated = draft.cvProfile ? { ...draft, ...profileForMatching(draft.cvProfile) } : draft;
      await changeCandidate({ action: "profile", ...updated });
      setSavedProfile(updated);
      setNotice("Profile saved.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save your profile.");
    } finally {
      setBusy(null);
    }
  }

  async function importCv(file: File) {
    if (verification.waiting) return;
    setBusy("upload");
    setError("");
    setNotice("");
    try {
      const cvProfile = await uploadCv(file, verification.token);
      setDraft((current) => ({ ...current, ...profileForMatching(cvProfile), cvProfile }));
      setNotice("Review your extracted profile, then save it.");
    } catch (error) {
      setError(error instanceof Error && error.name !== "TimeoutError" ? error.message : "The upload didn’t finish. Try again.");
    } finally {
      verification.reset();
      if (cvUpload.current) cvUpload.current.value = "";
      setBusy(null);
    }
  }

  async function changeVacancy(vacancy: SavedVacancy, action: "status" | "remove") {
    setBusy(vacancy.id);
    setNotice("");
    setError("");
    try {
      const status = vacancy.status === "applied" ? "saved" : "applied";
      await changeCandidate({ action, vacancyId: vacancy.id, status });
      setSaved((items) => action === "remove"
        ? items.filter((item) => item.id !== vacancy.id)
        : items.map((item) => item.id === vacancy.id ? { ...item, status } : item));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not update the vacancy.");
    } finally {
      setBusy(null);
    }
  }

  function startMatching() {
    if (!savedProfile) return;
    try {
      sessionStorage.setItem("my-job-agent.guest-profile", JSON.stringify({ ...savedProfile, source: savedProfile.cvProfile ? "pdf" : "manual" }));
      sessionStorage.removeItem("my-job-agent.guest-results");
    } catch {
      setError("Your browser couldn’t load this profile into matching.");
      return;
    }
    router.push("/match?refresh=1");
  }

  return (
    <>
      <header className="result-header">
        <div><h1>Your dashboard.</h1><p className="onboarding-intro">Manage your profile and keep track of the roles you want to pursue.</p></div>
        {savedProfile
          ? <button type="button" className="job-button" onClick={startMatching}>Refresh matches</button>
          : <Link className="job-button" href="/match">Find my matches</Link>}
      </header>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="dashboard-grid">
        <section className="dashboard-panel" aria-labelledby="shortlist-title">
          <h2 id="shortlist-title">Saved vacancies</h2>
          {saved.length === 0 ? <p className="onboarding-intro">Save a vacancy from your matches to find it here.</p> : (
            <ul className="dashboard-vacancies">
              {saved.map((vacancy) => (
                <li key={vacancy.id}>
                  <div className="dashboard-vacancy-header">
                    <div><h3>{vacancy.title}</h3><p>{vacancy.company}</p></div>
                    <span className={`vacancy-status vacancy-status-${vacancy.status}`}>{vacancy.status === "applied" ? "Applied" : "Saved"}</span>
                  </div>
                  {!vacancy.current && <p className="onboarding-intro">No longer in the latest feed</p>}
                  <div className="dashboard-vacancy-actions">
                    <button type="button" className="text-link" disabled={busy !== null} onClick={() => void changeVacancy(vacancy, "status")}>
                      {vacancy.status === "applied" ? "Mark as saved" : "Mark as applied"}
                    </button>
                    <Link className="text-link" href={`/dashboard/chat/${vacancy.id}`}>Discuss role</Link>
                    <a className="result-source" href={vacancy.url} target="_blank" rel="noopener">View on Remote OK</a>
                    <button type="button" className="result-source" disabled={busy !== null} onClick={() => void changeVacancy(vacancy, "remove")}>Remove</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="dashboard-panel" aria-labelledby="profile-title">
          <h2 id="profile-title">Your profile</h2>
          <div className="cv-dashboard-upload">
            <input type="file" hidden accept=".pdf,application/pdf" ref={cvUpload} onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importCv(file);
            }} />
            <button type="button" className="text-link" disabled={busy !== null || verification.waiting} onClick={() => cvUpload.current?.click()}>
              {busy === "upload" ? "Extracting your profile…" : draft.cvProfile ? "Replace from a CV" : "Build profile from a CV"}
            </button>
            <p>Text-based PDF, up to 5 MB and 20 pages.</p>
            {verification.challenge}
          </div>
          <form className="onboarding-form" onSubmit={saveProfile}>
            <label>Target role<input value={draft.role} onChange={(event) => setDraft({ ...draft, role: event.target.value })} maxLength={100} required /></label>
            {draft.cvProfile
              ? <CvProfileEditor profile={draft.cvProfile} onChange={(cvProfile) => setDraft({ ...draft, cvProfile })} />
              : <>
                  <label>Skills<input value={draft.skills} onChange={(event) => setDraft({ ...draft, skills: event.target.value })} maxLength={500} /></label>
                  <label>Relevant experience<textarea value={draft.experience} onChange={(event) => setDraft({ ...draft, experience: event.target.value })} maxLength={50_000} rows={6} required /></label>
                </>}
            <fieldset>
              <legend>Hiring markets</legend>
              <div className="market-options">
                {markets.map((market) => <label key={market}><input type="checkbox" checked={draft.markets.includes(market)} onChange={(event) => setDraft({
                  ...draft, markets: event.target.checked ? [...draft.markets, market] : draft.markets.filter((selected) => selected !== market),
                })} />{market}</label>)}
              </div>
            </fieldset>
            <button className="job-button" disabled={busy !== null}>{busy === "profile" ? "Saving…" : "Save profile"}</button>
          </form>
        </section>
      </div>
    </>
  );
}
