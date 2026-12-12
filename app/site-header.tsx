import Link from "next/link";
import { SignOutButton } from "./sign-out-button";

export function SiteHeader({ showNavigation = false, signedIn = false }: { showNavigation?: boolean; signedIn?: boolean }) {
  return (
    <header className="site-header site-width">
      <Link href="/" className="site-brand">
        <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
        My Job Agent
      </Link>
      <nav aria-label="Main navigation">
        {showNavigation && <Link href="/#how-it-works" className="site-nav-link">How it works</Link>}
        {signedIn ? <SignOutButton /> : <Link href="/sign-in" className="site-signin">Sign in</Link>}
      </nav>
    </header>
  );
}
