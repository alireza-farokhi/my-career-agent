export type TurnstileAction = "signup" | "cv_upload" | "match";

export type TurnstileBindings = {
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET?: string;
  BETTER_AUTH_URL?: string;
};

export async function checkTurnstile(request: Request, action: TurnstileAction, bindings: TurnstileBindings) {
  if (!bindings.TURNSTILE_SITE_KEY) return null;

  const deny = (status: number) => Response.json({
    message: status === 403 ? "Complete the security check and try again." : "The security check is temporarily unavailable.",
    error: { code: "security_check", message: status === 403 ? "Complete the security check and try again." : "The security check is temporarily unavailable." },
  }, { status, headers: { "Cache-Control": "no-store" } });
  const token = request.headers.get("X-Turnstile-Token");
  if (!token || token.length > 2048) return deny(403);
  if (!bindings.TURNSTILE_SECRET || !bindings.BETTER_AUTH_URL) return deny(503);

  const body = new URLSearchParams({ secret: bindings.TURNSTILE_SECRET, response: token });
  const remoteIp = request.headers.get("CF-Connecting-IP");
  if (remoteIp) body.set("remoteip", remoteIp);
  try {
    const hostname = new URL(bindings.BETTER_AUTH_URL).hostname;
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", body, signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return deny(503);
    const result = await response.json() as { success?: boolean; action?: string; hostname?: string };
    return result?.success === true && result.action === action && result.hostname === hostname ? null : deny(403);
  } catch {
    return deny(503);
  }
}
