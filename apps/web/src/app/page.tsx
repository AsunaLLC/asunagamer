import { readFileSync } from "node:fs";
import { levelCatalogPath, parseLevelCatalog } from "@purrhaps/core";
import { About } from "@/components/About";
import { Landing } from "@/components/Landing";
import { IS_STAGING, SITE_NAME, SITE_TAGLINE } from "@/lib/config";
import { faqs } from "@/lib/discovery";
import { absolute, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/", `${SITE_NAME} · Three free daily puzzles`, SITE_TAGLINE);

export default function Home() {
  // The random library's game count only: no daily data reaches this page's HTML.
  const gameCount = parseLevelCatalog(JSON.parse(readFileSync(`public/cdn/${levelCatalogPath()}`, "utf8"))).games.length;
  const questions = faqs();
  const about = <About gameCount={gameCount} questions={questions} />;
  if (IS_STAGING) return <Landing about={about} />;
  const publisher = { "@id": absolute("/#publisher") };
  const game = { "@id": absolute("/#game") };
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      { ...publisher, "@type": "Organization", name: "Asuna LLC" },
      { "@type": "WebSite", name: SITE_NAME, url: absolute("/"), publisher, mainEntity: game },
      {
        ...game,
        "@type": "VideoGame",
        name: SITE_NAME,
        description: SITE_TAGLINE,
        url: absolute("/"),
        image: absolute("/share.png"),
        gamePlatform: "Web browser",
        genre: "Puzzle",
        publisher,
      },
      {
        "@type": "FAQPage",
        "@id": absolute("/#faq"),
        url: absolute("/"),
        about: game,
        mainEntity: questions.map(({ question, answer }) => ({
          "@type": "Question",
          name: question,
          acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
      <Landing about={about} />
    </>
  );
}
