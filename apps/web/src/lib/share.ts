import { buildDayShareText, type DayShareEntry } from "@purrhaps/core";
import { encodeLink, type Group, type Player, type SocialLink } from "../social/links";
import { BASE_PATH, SITE_NAME } from "./config";

export type ShareOutcome = "shared" | "copied" | "failed";

function landingUrl(link?: SocialLink): string {
  return `${window.location.origin}${BASE_PATH.replace(/\/$/, "")}/${link ? encodeLink(link) : ""}`;
}

/** Keep published score formats without forwarding arbitrary text from a game. */
export function publicShareBody(body: string): string {
  const grid = /^[\p{Extended_Pictographic}️ \n]+$/u;
  const experiments = /^(?:🔬 \d{1,3} tests?(?: · 🐾 \d{1,3} left)?|⚖️ \d{1,3} weighings?)(?:\n[🟪⬛]+)*$/u;
  const summary = /^(?:\d{1,3} shots(?: · Perfect!)?|[0-3] of 3 pocketed|\d{1,3}\/\d{1,3} (?:pairs in order|paws)|\d{1,3}\.\d% accuracy)$/;
  const course = /^(?:Missed in 6|Hole in one!|No connection|\d{1,3} (?:strokes|links))$/;
  const rounds = /^\d{1,3}\/\d{1,3} correct\n[🟪⬛]+$/u;
  const ranked = /^[🟪🟧⬛]+\n[😻😼🙀] \d+\/\d+ (?:planets )?in the right spot$/u;
  const movies = /^🎬[🐾🎞🏁🙀️]+\n(?:Lost the scent before the credits\.|Purrfect: not a single detour\.|Sniffed out the finish with \d+ detours?\.)$/u;
  const prints = /^[🟪⬛]+\n🧶 (?:Every paw print lit\. Mewtex is filing a bug report\.|Banked it past Mewtex\. 🐾|Mewtex keeps the yarn\. 😼)$/u;
  const cuts = /^🐾 (?:Five deep cuts\. Purrfect dig\.|\d+ deep cuts?, \d+ paws? wasted)\n[🟪🟧⬜⬛]+$/u;
  const graphs = /^📈(?: [A-E][🟪⬛⬜]+){5}\n(?:🐾+ Curiosity didn't kill this cat\.|😿 Curiosity killed the cat\.)$/u;
  const stickers = /^[🐾🟧]+\nPounces (?:[⬛🟪]+|none)(?: 😿)?$/u;
  const walk = /^🐾 \d{1,2}-step walk(?:\n[🟪⬛]{10} \d{1,2}\/\d{1,2})+$/u;
  return [grid, experiments, summary, course, rounds, ranked, movies, prints, cuts, graphs, stickers, walk]
    .some((pattern) => pattern.test(body)) ? body : "";
}

/**
 * Share a finished day as one card. With a profile (today's puzzles only),
 * the link is a challenge carrying the day's scores.
 */
export function shareDay(puzzleNumber: number, entries: readonly DayShareEntry[], profile?: Player): Promise<ShareOutcome> {
  return share(() => buildDayShareText({
    siteName: SITE_NAME,
    puzzleNumber,
    entries: entries.map((e) => ({ ...e, result: { ...e.result, shareBody: publicShareBody(e.result.shareBody) } })),
    url: landingUrl(profile && { kind: "challenge", player: profile, scores: entries.map((e) => e.result) }),
  }));
}

export function shareInvite(player: Player, group: Group): Promise<ShareOutcome> {
  return share(() => `Join my ${SITE_NAME} group:\n${landingUrl({ kind: "invite", player, group })}`);
}

/** Native share sheet on touch devices, clipboard elsewhere. */
async function share(buildText: () => string): Promise<ShareOutcome> {
  try {
    const text = buildText();
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ text });
      return "shared";
    }
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    // Invalid link data, share sheet cancelled or clipboard blocked.
    return "failed";
  }
}
