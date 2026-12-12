"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signOut();
      if (!result.error) {
        window.location.replace("/sign-in");
        return;
      }
    } catch {
      // Let the candidate retry if the account service is unavailable.
    }
    setError("Could not sign out. Please try again.");
    setBusy(false);
  }

  return (
    <>
      {error && <span className="form-error" role="alert">{error}</span>}
      <button type="button" className="site-signin cursor-pointer" disabled={busy} onClick={() => void signOut()}>
        {busy ? "Signing out…" : "Sign out"}
      </button>
    </>
  );
}
