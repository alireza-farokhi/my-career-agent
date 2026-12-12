import type { MatchInput } from "./matching";
import { isCvProfile, type CvProfile } from "./cv-profile";

export type CandidateProfile = MatchInput & { cvProfile: CvProfile | null };

export type SavedVacancy = {
  id: string;
  title: string;
  company: string;
  url: string;
  applyUrl: string;
  current: number;
  status: "saved" | "applied";
};

export async function getCandidateProfile(db: D1Database, userId: string): Promise<CandidateProfile | null> {
  const row = await db.prepare(`
    SELECT experience, skills, role, markets, cv_profile AS cvProfile FROM candidate_profiles WHERE user_id = ?
  `).bind(userId).first<Omit<CandidateProfile, "markets" | "cvProfile"> & { markets: string; cvProfile: string | null }>();
  if (!row) return null;
  const cvProfile: unknown = row.cvProfile ? JSON.parse(row.cvProfile) : null;
  return { ...row, markets: JSON.parse(row.markets), cvProfile: isCvProfile(cvProfile) ? cvProfile : null };
}

export function prepareCandidateProfile(db: D1Database, userId: string, profile: CandidateProfile, importDraft: boolean) {
  const conflict = importDraft
    ? "DO NOTHING"
    : "DO UPDATE SET experience = excluded.experience, skills = excluded.skills, role = excluded.role, markets = excluded.markets, cv_profile = excluded.cv_profile, updated_at = CURRENT_TIMESTAMP";
  return db.prepare(`
    INSERT INTO candidate_profiles (user_id, experience, skills, role, markets, cv_profile)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (user_id) ${conflict}
  `).bind(userId, profile.experience, profile.skills, profile.role, JSON.stringify(profile.markets),
    profile.cvProfile ? JSON.stringify(profile.cvProfile) : null);
}

export function prepareSaveVacancy(db: D1Database, userId: string, vacancyId: string) {
  return db.prepare(`
    INSERT INTO candidate_saved_vacancies (user_id, vacancy_id) VALUES (?, ?)
    ON CONFLICT (user_id, vacancy_id) DO NOTHING
  `).bind(userId, vacancyId);
}

export async function getSavedVacancies(db: D1Database, userId: string) {
  const { results } = await db.prepare(`
    SELECT v.id, v.title, v.company, v.listing_url AS url, v.apply_url AS applyUrl,
           v.in_latest_feed AS current, s.status
    FROM candidate_saved_vacancies s
    JOIN vacancies v ON v.id = s.vacancy_id
    WHERE s.user_id = ?
    ORDER BY s.saved_at DESC, v.id
  `).bind(userId).all<SavedVacancy>();
  return results;
}
