import { readFileSync } from "node:fs";
import { levelCatalogPath, parseLevelCatalog } from "@purrhaps/core";

export interface GuideGame {
  id: string;
  title: string;
  tagline: string;
  rules: string;
}

/**
 * Every playable game's title, tagline and how-to-play rules, for pages
 * rendered at build time. The game list is the random library's catalog; the
 * rules are the text each game's help dialog shows (`purrhaps.rules` in
 * `games/<id>/package.json`). Never daily slots, levels or answers.
 */
export function guideGames(): GuideGame[] {
  const { games } = parseLevelCatalog(JSON.parse(readFileSync(`public/cdn/${levelCatalogPath()}`, "utf8")));
  return games
    .map(({ game, title, tagline }) => ({ id: game.id, title, tagline: tagline ?? "", rules: rulesOf(game.id) }))
    .sort((a, b) => a.title.localeCompare(b.title, "en"));
}

function rulesOf(id: string): string {
  if (!/^[a-z0-9-]+$/.test(id)) return "";
  try {
    const rules: unknown = JSON.parse(readFileSync(`../../games/${id}/package.json`, "utf8")).purrhaps?.rules;
    return typeof rules === "string" ? rules : "";
  } catch {
    return "";
  }
}
