import type { ReactNode } from "react";
import { BASE_PATH } from "@/lib/config";
import { Wordmark } from "./Mascot";

/** Where players reach us. Cloudflare Email Routing forwards it to our inbox. */
export const SUPPORT_EMAIL = "support@purrhaps.io";

/** The support address as a mail link. */
export function SupportLink() {
  return <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;
}

/** A plain text page (how to play, privacy policy, terms) with the site header. */
export function LegalPage({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <div className="page">
      <header className="site-header">
        <a className="wordmark" href={`${BASE_PATH}/`}>
          <Wordmark />
        </a>
      </header>
      <main className="legal">
        <h1>{title}</h1>
        {updated && <p className="muted">Last updated {updated}</p>}
        {children}
      </main>
      <LegalFooter />
    </div>
  );
}

/** Links to how to play, the privacy policy and terms, for the foot of a page. */
export function LegalFooter() {
  return (
    <footer className="site-footer muted">
      <a href={`${BASE_PATH}/how-to-play/`}>How to play</a>
      <span aria-hidden="true">·</span>
      <a href={`${BASE_PATH}/privacy/`}>Privacy</a>
      <span aria-hidden="true">·</span>
      <a href={`${BASE_PATH}/terms/`}>Terms</a>
    </footer>
  );
}
