"use client";

import { useState } from "react";
import { AccountForm } from "../account-form";

export function SignInForm() {
  const [creating, setCreating] = useState(false);

  return (
    <section className="onboarding-card">
      <h1>{creating ? "Create an account" : "Sign in"}</h1>
      <AccountForm onModeChange={setCreating} onAuthenticated={() => window.location.replace("/dashboard")} />
    </section>
  );
}
