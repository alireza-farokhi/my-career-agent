export type WorkEntry = { role: string; company: string; period: string; highlights: string[] };
export type EducationEntry = { credential: string; institution: string; period: string };

export type CvProfile = {
  headline: string;
  summary: string;
  skills: string[];
  work: WorkEntry[];
  education: EducationEntry[];
};

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown, max: number): value is string {
  return typeof value === "string" && value.length <= max;
}

function textList(value: unknown, amount: number, max: number): value is string[] {
  return Array.isArray(value) && value.length <= amount && value.every((item) => text(item, max));
}

export function isCvProfile(value: unknown): value is CvProfile {
  return record(value)
    && text(value.headline, 200) && text(value.summary, 2_000) && textList(value.skills, 60, 100)
    && Array.isArray(value.work) && value.work.length <= 20
    && value.work.every((entry) => record(entry) && text(entry.role, 160) && text(entry.company, 160)
      && text(entry.period, 100) && textList(entry.highlights, 10, 700))
    && Array.isArray(value.education) && value.education.length <= 12
    && value.education.every((entry) => record(entry) && text(entry.credential, 200)
      && text(entry.institution, 180) && text(entry.period, 100));
}

export function redactCvContact(text: string) {
  return text
    .replace(/https?:\/\/\S+|(?:www\.)?linkedin\.com\/\S+/gi, "[link removed]")
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, "[email removed]")
    .replace(/\+\d[\d ().-]{7,}\d/g, "[phone removed]");
}

export function profileForMatching(profile: CvProfile) {
  const experience = [
    profile.headline,
    profile.summary,
    ...profile.work.map(({ role, company, period, highlights }) => [
      [role, company, period].filter(Boolean).join(" · "),
      ...highlights,
    ].filter(Boolean).join("\n")),
    ...profile.education.map(({ credential, institution, period }) => [credential, institution, period].filter(Boolean).join(" · ")),
  ].filter((item) => item.trim()).join("\n\n").slice(0, 50_000);
  const skills = profile.skills.map((skill) => skill.trim()).filter(Boolean).join(", ").slice(0, 500);
  return { experience, skills };
}
