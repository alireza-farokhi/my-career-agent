import { getCandidateProfile } from "../candidate";
import { sharedProfileSkills } from "../matching";
import { redactCvContact } from "../cv-profile";

export async function getChatVacancy(db: D1Database, vacancyId: string) {
  return db.prepare(`
    SELECT title, company, description, location, listing_url AS listingUrl,
           in_latest_feed AS inLatestFeed
    FROM vacancies WHERE id = ?
  `).bind(vacancyId).first<{
    title: string;
    company: string;
    description: string;
    location: string;
    listingUrl: string;
    inLatestFeed: number;
  }>();
}

export async function getVacancyChatContext(db: D1Database, userId: string, vacancyId: string) {
  const [vacancy, profile] = await Promise.all([
    getChatVacancy(db, vacancyId),
    getCandidateProfile(db, userId),
  ]);
  if (!vacancy) return null;

  const listing = `${vacancy.title} ${vacancy.description}`;
  return {
    vacancy: { ...vacancy, description: vacancy.description.slice(0, 8_000) },
    candidate: profile ? {
      role: profile.role,
      skills: profile.cvProfile?.skills ?? profile.skills,
      experience: redactCvContact(profile.experience).slice(0, 8_000),
      sharedSkills: sharedProfileSkills(profile, listing).slice(0, 12),
    } : null,
  };
}
