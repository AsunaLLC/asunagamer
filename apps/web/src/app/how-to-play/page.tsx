import { CHARACTER } from "@purrhaps/theme";
import { LegalPage } from "@/components/LegalPage";
import { BASE_PATH, IS_STAGING, PREMIUM_ENABLED, SITE_NAME } from "@/lib/config";
import { aboutText, faqs } from "@/lib/discovery";
import { guideGames } from "@/lib/guide";
import { absolute, pageMetadata } from "@/lib/seo";

const games = guideGames();

export const metadata = pageMetadata("/how-to-play/", `How to play ${SITE_NAME} · Rules for all ${games.length} daily puzzle games`,
  `How ${SITE_NAME} works: three free daily puzzles, how the Purr Meter scores them, and the rules of every word, logic, memory and number game ${CHARACTER.name} sets.`);

/** Plain rules for people and crawlers: the day, the score and every game's help text. No daily data. */
export default function HowToPlayPage() {
  const [how, , , scoring] = faqs();
  const data = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": absolute("/how-to-play/#games"),
    name: `${SITE_NAME} puzzle games`,
    numberOfItems: games.length,
    itemListElement: games.map(({ id, title, tagline }, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: title,
      description: tagline,
      url: absolute(`/how-to-play/#${id}`),
    })),
  };
  return (
    <LegalPage title={`How to play ${SITE_NAME}`}>
      {!IS_STAGING && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
      )}
      <p>{aboutText(games.length)}</p>

      <h2>A day of puzzles</h2>
      <p>{how!.answer}</p>
      <p>
        <a href={`${BASE_PATH}/play/`}>Play today&apos;s puzzles</a>, browse <a href={`${BASE_PATH}/games/`}>past days</a> or
        spin for a <a href={`${BASE_PATH}/spin/`}>random game</a>.
        {PREMIUM_ENABLED &&
          " One random game a day is free, the same for everyone. Premium adds past days and unlimited random games."}{" "}
        Random games never count toward your streak or the Purr Meter.
      </p>

      <h2>Scoring and the Purr Meter</h2>
      <p>{scoring!.answer}</p>

      <h2>The games</h2>
      <p>Each game has a short animated how-to-play before you start. These are the rules it shows.</p>
      {games.map(({ id, title, tagline, rules }) => (
        <section key={id} id={id} className="guide-game" aria-labelledby={`${id}-title`}>
          <h3 id={`${id}-title`}>{title}</h3>
          <p className="guide-tagline">{tagline}</p>
          {rules && <p>{rules}</p>}
        </section>
      ))}
    </LegalPage>
  );
}
