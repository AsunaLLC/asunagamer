import { readFileSync } from "node:fs";
import { levelCatalogPath, parseLevelCatalog } from "@purrhaps/core";
import { PREMIUM_ENABLED, SITE_NAME, SITE_TAGLINE } from "@/lib/config";
import { aboutText, faqs } from "@/lib/discovery";
import { absolute } from "@/lib/seo";

export const dynamic = "force-static";

/** A plain summary for AI assistants (llmstxt.org). The random library's titles and taglines only: no days, answers or levels. */
export function GET() {
  const { games } = parseLevelCatalog(JSON.parse(readFileSync(`public/cdn/${levelCatalogPath()}`, "utf8")));
  const list = games
    .map(({ title, tagline }) => ({ title, tagline }))
    .sort((a, b) => a.title.localeCompare(b.title, "en"))
    .map(({ title, tagline }) => `- ${title}: ${tagline}`);
  const text = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_TAGLINE}`,
    "",
    aboutText(games.length),
    "",
    `${SITE_NAME} is made by Asuna LLC. It is not affiliated with Wordle, The New York Times or any other puzzle game, ` +
      `nor with other apps, channels or organisations called ${SITE_NAME}.`,
    "",
    "## Pages",
    "",
    `- [Today's puzzles](${absolute("/")}): the landing page, with today's three puzzles, the Purr Meter and the questions below`,
    `- [How to play](${absolute("/how-to-play/")}): how a day works, the Purr Meter score and the rules of every game`,
    `- [Play](${absolute("/play/")}): play today's puzzles in order`,
    `- [Puzzle games and daily archive](${absolute("/games/")}): every game with a short description, and past days`,
    `- [Random game](${absolute("/spin/")}): a random game and level${PREMIUM_ENABLED ? ", one a day free for everyone and unlimited with Premium" : ""}`,
    "",
    "## Games",
    "",
    ...list,
    "",
    "## Questions",
    "",
    ...faqs().flatMap(({ question, answer }) => [`### ${question}`, "", answer, ""]),
    "## Optional",
    "",
    `- [Privacy](${absolute("/privacy/")})`,
    `- [Terms](${absolute("/terms/")})`,
    "",
  ].join("\n");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
