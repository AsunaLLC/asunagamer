import { readFileSync } from "node:fs";
import { levelCatalogPath, parseLevelCatalog } from "@purrhaps/core";
import { About } from "@/components/About";
import { Landing } from "@/components/Landing";
import { IS_STAGING, SAME_AS, SITE_NAME, SITE_TAGLINE } from "@/lib/config";
import { faqs } from "@/lib/discovery";
import { absolute, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/", `${SITE_NAME} · Daily cat puzzle games, three free a day`, SITE_TAGLINE);

export default function Home() {
  // The random library's game count only: no daily data reaches this page's HTML.
  const gameCount = parseLevelCatalog(JSON.parse(readFileSync(`public/cdn/${levelCatalogPath()}`, "utf8"))).games.length;
  const questions = faqs();
  const about = <About gameCount={gameCount} questions={questions} />;
  if (IS_STAGING) return <Landing about={about} />;
  const publisher = { "@id": absolute("/#publisher") };
  const site = { "@id": absolute("/#website") };
  const game = { "@id": absolute("/#game") };
  const sameAs = SAME_AS.length ? { sameAs: [...SAME_AS] } : {};
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      { ...publisher, "@type": "Organization", name: "Asuna LLC", url: absolute("/"), logo: absolute("/icons/icon-512.png") },
      {
        ...site,
        "@type": "WebSite",
        name: SITE_NAME,
        alternateName: "purrhaps.io",
        url: absolute("/"),
        description: SITE_TAGLINE,
        inLanguage: "en",
        publisher,
        mainEntity: game,
        ...sameAs,
      },
      {
        ...game,
        "@type": "VideoGame",
        name: SITE_NAME,
        description: SITE_TAGLINE,
        url: absolute("/"),
        image: absolute("/share.png"),
        // Tells this Purrhaps apart from apps, shelters and channels with the same name.
        disambiguatingDescription: `The daily puzzle website at purrhaps.io, where Mewtex the cat sets three puzzles a day from ${gameCount} games.`,
        gamePlatform: "Web browser",
        genre: ["Puzzle", "Word game", "Logic puzzle"],
        inLanguage: "en",
        isPartOf: site,
        publisher,
        ...sameAs,
      },
      {
        "@type": "FAQPage",
        "@id": absolute("/#faq"),
        url: absolute("/"),
        isPartOf: site,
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
