import type { Metadata } from "next";
import { LegalFooter } from "@/components/LegalPage";
import { Wordmark } from "@/components/Mascot";
import { BASE_PATH, SITE_NAME } from "@/lib/config";

export const metadata: Metadata = { title: `Page not found · ${SITE_NAME}` };

/**
 * Every unknown URL. The static export writes this as 404.html, which Cloudflare
 * Pages (production and staging) and scripts/serve-static.mjs serve with a 404
 * status. Plain links, not the client router: the URL isn't a real route.
 */
export default function NotFound() {
  return (
    <div className="page">
      <header className="site-header">
        <a className="wordmark" href={`${BASE_PATH}/`}>
          <Wordmark />
        </a>
      </header>
      <main className="not-found">
        <img
          className="not-found-art"
          src={`${BASE_PATH}/mewtex-404.svg`}
          width={912}
          height={865}
          alt="Mewtex leaning over an empty cardboard box"
          // Every page carries this boundary; eager, React would preload the art on all of them.
          loading="lazy"
        />
        <div className="not-found-text">
          <h1>Page not found</h1>
          <p className="not-found-line">“I checked the box twice. Whatever you were looking for isn’t in it.”</p>
          <p className="muted">The link may be old or mistyped.</p>
        </div>
        <a className="primary-button" href={`${BASE_PATH}/`}>
          Go to today’s puzzles
        </a>
      </main>
      <LegalFooter />
    </div>
  );
}
