export async function changeCandidate(payload: Record<string, unknown>) {
  const response = await fetch("/api/candidate", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(result?.error ?? "We couldn’t save that change. Try again.");
  }
}
