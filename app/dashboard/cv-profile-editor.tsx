import type { CvProfile, EducationEntry, WorkEntry } from "@/lib/cv-profile";

export function CvProfileEditor({ profile, onChange }: { profile: CvProfile; onChange: (profile: CvProfile) => void }) {
  function editWork(index: number, change: Partial<WorkEntry>) {
    onChange({ ...profile, work: profile.work.map((entry, i) => i === index ? { ...entry, ...change } : entry) });
  }

  function editEducation(index: number, change: Partial<EducationEntry>) {
    onChange({ ...profile, education: profile.education.map((entry, i) => i === index ? { ...entry, ...change } : entry) });
  }

  return (
    <>
      <label>Professional headline<input value={profile.headline} maxLength={200} onChange={(event) => onChange({ ...profile, headline: event.target.value })} /></label>
      <label>Professional summary<textarea value={profile.summary} rows={4} maxLength={2_000} onChange={(event) => onChange({ ...profile, summary: event.target.value })} /></label>
      <label>Skills, one per line<textarea value={profile.skills.join("\n")} rows={4} onChange={(event) => onChange({
        ...profile, skills: event.target.value.split("\n").slice(0, 60).map((skill) => skill.slice(0, 100)),
      })} /></label>
      <fieldset className="cv-section">
        <legend>Work history</legend>
        {profile.work.map((entry, index) => (
          <fieldset className="cv-entry" key={index}>
            <legend>{entry.role || `Role ${index + 1}`}</legend>
            <label>Role<input value={entry.role} maxLength={160} onChange={(event) => editWork(index, { role: event.target.value })} /></label>
            <label>Company<input value={entry.company} maxLength={160} onChange={(event) => editWork(index, { company: event.target.value })} /></label>
            <label>Dates<input value={entry.period} maxLength={100} onChange={(event) => editWork(index, { period: event.target.value })} /></label>
            <label>Highlights, one per line<textarea rows={4} value={entry.highlights.join("\n")} onChange={(event) => editWork(index, {
              highlights: event.target.value.split("\n").slice(0, 10).map((point) => point.slice(0, 700)),
            })} /></label>
            <button type="button" className="text-link" onClick={() => onChange({ ...profile, work: profile.work.filter((_, i) => i !== index) })}>Remove role</button>
          </fieldset>
        ))}
        {profile.work.length < 20 && <button type="button" className="text-link" onClick={() => onChange({
          ...profile, work: [...profile.work, { role: "", company: "", period: "", highlights: [] }],
        })}>Add a role</button>}
      </fieldset>
      <fieldset className="cv-section">
        <legend>Education</legend>
        {profile.education.map((entry, index) => (
          <fieldset className="cv-entry" key={index}>
            <legend>{entry.credential || `Qualification ${index + 1}`}</legend>
            <label>Qualification<input value={entry.credential} maxLength={200} onChange={(event) => editEducation(index, { credential: event.target.value })} /></label>
            <label>Institution<input value={entry.institution} maxLength={180} onChange={(event) => editEducation(index, { institution: event.target.value })} /></label>
            <label>Dates<input value={entry.period} maxLength={100} onChange={(event) => editEducation(index, { period: event.target.value })} /></label>
            <button type="button" className="text-link" onClick={() => onChange({ ...profile, education: profile.education.filter((_, i) => i !== index) })}>Remove qualification</button>
          </fieldset>
        ))}
        {profile.education.length < 12 && <button type="button" className="text-link" onClick={() => onChange({
          ...profile, education: [...profile.education, { credential: "", institution: "", period: "" }],
        })}>Add a qualification</button>}
      </fieldset>
    </>
  );
}
