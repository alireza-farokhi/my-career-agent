import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { SiteHeader } from "../site-header";
import { SignInForm } from "./sign-in-form";

export default async function SignInPage() {
  if (await getSession(new Headers(await headers()))) redirect("/dashboard");

  return (
    <div className="job-site">
      <SiteHeader />
      <main className="site-width onboarding-main account-main">
        <SignInForm />
      </main>
    </div>
  );
}
