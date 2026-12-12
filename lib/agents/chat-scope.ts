export const VACANCY_CHAT_AGENT = "vacancy-chat-agent";
export const MAX_CHAT_MESSAGE_LENGTH = 4_000;

export function isVacancyId(value: string): boolean {
  return /^\d{1,32}$/.test(value);
}
