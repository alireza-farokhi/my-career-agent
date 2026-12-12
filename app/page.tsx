import Image from "next/image";
import Link from "next/link";
import { SiteHeader } from "./site-header";

export default function Home() {
  return (
    <div className="job-site">
      <SiteHeader showNavigation />
      <main>
        <section className="home-hero site-width" aria-labelledby="home-title">
          <div className="hero-copy">
            <p className="hero-context"><span aria-hidden="true" /> Job matching for remote tech roles</p>
            <h1 id="home-title">Find the role that fits.</h1>
            <p className="hero-description">Start with your CV and see which remote jobs fit your experience. Get a clear reason for each match and a plan for what to do next.</p>
            <div className="hero-actions">
              <Link href="/match" className="job-button">Find my matches <span aria-hidden="true">↗</span></Link>
              <small>Start without an account</small>
            </div>
          </div>
          <figure className="hero-visual">
            <Image
              src="/career-hero.jpg"
              alt="A remote worker at a desk overlooking a wooded valley"
              fill
              unoptimized
              preload
              sizes="(max-width: 780px) 100vw, 53vw"
              className="hero-image"
            />
            <figcaption className="hero-match">
              <div className="hero-match-top">
                <span>Example match</span>
                <span className="hero-match-score">94<span>/100</span></span>
              </div>
              <strong>Senior Platform Engineer</strong>
              <p>Kubernetes operations and CI/CD ownership</p>
            </figcaption>
          </figure>
        </section>
        <section id="how-it-works" className="home-features site-width" aria-labelledby="features-title">
          <div className="features-heading">
            <h2 id="features-title">From CV to shortlist.</h2>
            <p>Three steps to a search that starts with your experience.</p>
          </div>
          <ol className="feature-list">
            <li><span>01</span><h3>Build your profile</h3><p>Upload a CV or add your skills and experience by hand.</p></li>
            <li><span>02</span><h3>See where you fit</h3><p>Choose a target role and hiring markets, then see ranked vacancies and why they match.</p></li>
            <li><span>03</span><h3>Plan your next move</h3><p>Open the application or ask the Career Roadmap Agent how to prepare for the role.</p></li>
          </ol>
        </section>
      </main>
      <footer className="home-footer site-width">
        <Link href="/">My Job Agent</Link>
        <a href="https://remoteok.com/">Vacancies from Remote OK</a>
      </footer>
    </div>
  );
}
