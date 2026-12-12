import { isCvProfile } from "./cv-profile";

export async function uploadCv(file: File, token?: string) {
  if (file.size > 5 * 1024 * 1024 || !file.name.toLowerCase().endsWith(".pdf")) {
    throw new Error("Choose a text-based PDF up to 5 MB.");
  }
  const body = new FormData();
  body.append("file", file);
  const response = await fetch("/api/cv/extract", {
    method: "POST", body, signal: AbortSignal.timeout(75_000),
    headers: token ? { "X-Turnstile-Token": token } : undefined,
  });
  const result = await response.json().catch(() => null) as { profile?: unknown; error?: { message?: string } } | null;
  if (!response.ok || !isCvProfile(result?.profile)) {
    throw new Error(result?.error?.message ?? "We couldn’t build a profile from this PDF. Try another file or enter your experience manually.");
  }
  return result.profile;
}
