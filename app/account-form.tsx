"use client";

import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

export function AccountForm({ startWithSignup = false, onAuthenticated, onModeChange }: {
  startWithSignup?: boolean;
  onAuthenticated?: () => void | Promise<void>;
  onModeChange?: (creating: boolean) => void;
}) {
  const [creating, setCreating] = useState(startWithSignup);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email")).trim();
    const password = String(values.get("password"));
    const name = String(values.get("name") ?? "").trim();
    if (creating && !name) {
      setError("Enter your name.");
      return;
    }

    setError("");
    setBusy(true);
    try {
      const result = creating
        ? await authClient.signUp.email({ name, email, password })
        : await authClient.signIn.email({ email, password });
      if (result.error) {
        setError(result.error.status === 429
          ? "Too many attempts. Wait a minute and try again."
          : creating
            ? "Could not create your account. Check your details or try signing in."
            : "Could not sign in. Check your email and password and try again.");
        return;
      }
      await onAuthenticated?.();
    } catch {
      setError("Could not reach the account service. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form key={String(creating)} onSubmit={submit} className="onboarding-form">
      {creating && <label>Name<input name="name" autoComplete="name" required /></label>}
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <label>
        Password
        <input
          name="password"
          type="password"
          autoComplete={creating ? "new-password" : "current-password"}
          minLength={creating ? 8 : undefined}
          maxLength={128}
          required
        />
        {creating && <span className="account-password-hint">Use at least 8 characters.</span>}
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="job-button" disabled={busy}>
        {busy ? (creating ? "Creating account…" : "Signing in…") : creating ? "Create an account" : "Sign in"}
      </button>
      <button
        type="button"
        className="text-link text-sm"
        disabled={busy}
        onClick={() => { setCreating(!creating); onModeChange?.(!creating); setError(""); }}
      >
        {creating ? "Already have an account? Sign in" : "New to My Job Agent? Create an account"}
      </button>
    </form>
  );
}
