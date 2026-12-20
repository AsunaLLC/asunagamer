import { readFileSync } from "node:fs";
import { levelCatalogPath, parseLevelCatalog } from "@purrhaps/core";
import { GameBrowser } from "@/components/GameBrowser";
import { BASE_PATH, SITE_NAME } from "@/lib/config";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/games/", `Puzzle games and daily archive · ${SITE_NAME}`,
  "Browse past puzzle days and learn how to play Mewtex's word, logic, memory and number games.");

export default function GamesPage() {
  // Only the random library's general descriptions, never daily slots or level names.
  const catalog = parseLevelCatalog(JSON.parse(readFileSync(`public/cdn/${levelCatalogPath()}`, "utf8")));
  return (
    <GameBrowser>
      <details className="game-guide">
        <summary>Meet the puzzle games</summary>
        <p>Play <a href={`${BASE_PATH}/play/`}>today's three puzzles</a> in order or spin for a <a href={`${BASE_PATH}/spin/`}>random game</a>.</p>
        <dl>
          {catalog.games.sort((a, b) => a.title.localeCompare(b.title, "en")).map(({ game, title, tagline }) => (
            <div key={game.id}>
              <dt>{title}</dt>
              <dd>{tagline}</dd>
            </div>
          ))}
        </dl>
      </details>
    </GameBrowser>
  );
}
