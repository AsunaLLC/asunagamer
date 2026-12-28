/**
 * Share text for a finished day and for a random game. One X post's worth
 * (280 weighted characters, X's counting) for any result, and plain enough to
 * paste anywhere: no Markdown, no column that needs a monospace font, no
 * spoilers. The host builds it from the stored results alone: the game's
 * title, its result line (`formatResultScore`) and its tier; never the
 * game's own `shareBody`.
 *
 *   Purrhaps #5 · 183/300
 *   🟧🟧🟧🟧🟧⬜🐱⬜⬜⬜
 *
 *   🟩 Purrlap · 21/24 placements
 *   🟪 Shedding Season · Solved in 1/4
 *   ❌ Purrjury · Out of tries
 *
 *   17 short of Mewtex
 *   https://purrhaps.io/
 */
import { type DayMeter, dayMeter } from "./meter";
import { PUZZLES_PER_DAY } from "./queue";
import { formatResultScore, type PuzzleResult, scoreTier, type ScoreTier } from "./results";

/** One square per puzzle, in the site's tier colours. A miss is a cross, so it never reads as an empty square. */
export const SHARE_TIER_EMOJI: Readonly<Record<ScoreTier, string>> = {
  purrfect: "🟪",
  great: "🟩",
  good: "🟧",
  cleared: "🟨",
  missed: "❌",
};
/** The Purr Meter's empty squares, and Mewtex at his mark. */
export const SHARE_EMPTY = "⬜";
export const SHARE_MEWTEX = "🐱";

/** The meter in squares: 9 of them for the day's points, with Mewtex between the 6th and 7th (200 of 300). */
export const SHARE_BAR_SQUARES = 9;

/** X's limit for one post, in its weighted characters. */
export const X_POST_LIMIT = 280;
/** What X counts any link as, however long. */
const X_LINK_WEIGHT = 23;
const LINK = /https?:\/\/\S+/g;

/**
 * Length as X counts it (twitter-text's v3 rules): a link is 23, Latin and
 * most punctuation 1, anything else (emoji, CJK) 2. Each code point is
 * counted on its own, so an emoji sequence (a variation selector, a ZWJ
 * family) counts at least what X counts, never less.
 */
export function xWeightedLength(text: string): number {
  let length = 0;
  const rest = text.normalize("NFC").replace(LINK, () => {
    length += X_LINK_WEIGHT;
    return "";
  });
  for (const ch of rest) {
    const c = ch.codePointAt(0)!;
    const light = c <= 0x10ff || (c >= 0x2000 && c <= 0x200d) || (c >= 0x2010 && c <= 0x201f) || (c >= 0x2032 && c <= 0x2037);
    length += light ? 1 : 2;
  }
  return length;
}

/** The squares for the day's meter: filled in the day's tier colour, Mewtex at 200. */
export function shareMeterBar(meter: Pick<DayMeter, "total" | "max" | "target" | "tier">): string {
  // In whole numbers: 250 of 300 is 7.5 squares exactly, never 7.4999.
  const mewtexAt = Math.round((meter.target * SHARE_BAR_SQUARES) / meter.max);
  let filled = Math.round((meter.total * SHARE_BAR_SQUARES) / meter.max);
  // The squares never say more or less than the total does: short of Mewtex stays short of him,
  // reaching him fills up to him, anything shy of the maximum leaves a square, and any points show one.
  if (meter.total < meter.target) filled = Math.min(filled, mewtexAt - 1);
  else filled = Math.max(filled, mewtexAt);
  if (meter.total < meter.max) filled = Math.min(filled, SHARE_BAR_SQUARES - 1);
  if (meter.total > 0) filled = Math.max(filled, 1);
  // A day without a win only has points from results saved before every loss scored 0: it fills like the lowest win.
  const fill = SHARE_TIER_EMOJI[meter.tier === null || meter.tier === "missed" ? "cleared" : meter.tier];
  const squares = Array.from({ length: SHARE_BAR_SQUARES }, (_, i) => (i < filled ? fill : SHARE_EMPTY));
  squares.splice(mewtexAt, 0, SHARE_MEWTEX);
  return squares.join("");
}

/** How the day went against Mewtex, in a few words. */
export function shareVerdict(meter: Pick<DayMeter, "total" | "target" | "purrfect">): string {
  const by = meter.total - meter.target;
  if (meter.purrfect) return `Purrfect day! Beat Mewtex by ${by}`;
  if (by > 0) return `Beat Mewtex by ${by}`;
  if (by === 0) return `Beat Mewtex, right on ${meter.target}`;
  return `${-by} short of Mewtex`;
}

/**
 * A result line made shorter, or null when it can't be: the note goes
 * ("9 jumps (Purrfect in 7)" to "9 jumps"), then the unit after a count or
 * percentage ("21/24 placements" to "21/24", "87.5% accuracy" to "87.5%").
 */
export function shortShareScore(label: string): string | null {
  const bare = label.replace(/ \([^()]*\)$/, "");
  if (bare !== label) return bare;
  const number = /^(\d+\/\d+|\d+(?:\.\d+)?%) \S.*$/.exec(label)?.[1];
  return number ?? null;
}

interface ShareLine {
  emoji: string;
  title: string;
  score: string | null;
}

const lineText = (l: ShareLine) => `${l.emoji} ${l.title}${l.score ? ` · ${l.score}` : ""}`;

/**
 * Lay out the text, shortening it until it fits one X post. In order, one
 * line at a time, the longest first: shorten each score (`shortShareScore`),
 * then leave scores out, then cut titles short. The header with the total,
 * the meter, the verdict and the link always stay.
 */
function fitToPost(lines: ShareLine[], compose: (lines: readonly string[]) => string): string {
  const text = () => compose(lines.map(lineText));
  const longestFirst = () => [...lines].sort((a, b) => xWeightedLength(lineText(b)) - xWeightedLength(lineText(a)));
  for (const l of longestFirst()) {
    if (xWeightedLength(text()) <= X_POST_LIMIT) return text();
    for (let short = l.score && shortShareScore(l.score); short; short = shortShareScore(short)) l.score = short;
  }
  for (const l of longestFirst()) {
    if (xWeightedLength(text()) <= X_POST_LIMIT) return text();
    l.score = null;
  }
  while (xWeightedLength(text()) > X_POST_LIMIT) {
    const l = longestFirst()[0];
    const chars = l ? Array.from(l.title.replace(/…$/, "")) : [];
    if (!l || chars.length <= 1) break;
    l.title = `${chars.slice(0, -1).join("").trimEnd()}…`;
  }
  return text();
}

export interface DayShareEntry {
  title: string;
  result: PuzzleResult;
}

/** The finished day as one post: the total, the meter against Mewtex, a line per puzzle, the verdict, the link. */
export function buildDayShareText(opts: { siteName: string; puzzleNumber: number; entries: readonly DayShareEntry[]; url: string }): string {
  const { siteName, puzzleNumber, entries, url } = opts;
  const meter = dayMeter(entries.map((e) => e.result), PUZZLES_PER_DAY);
  const lines = entries.map(({ title, result }) => ({
    emoji: SHARE_TIER_EMOJI[scoreTier(result)],
    title,
    score: formatResultScore(result),
  }));
  return fitToPost(lines, (puzzleLines) =>
    [`${siteName} #${puzzleNumber} · ${meter.total}/${meter.max}`, shareMeterBar(meter), "", ...puzzleLines, "", shareVerdict(meter), url].join("\n"),
  );
}

/** A random game as one post, in the day's style: its tier, title and result line, and the link home. */
export function buildSpinShareText(opts: {
  siteName: string;
  title: string;
  result: Pick<PuzzleResult, "outcome" | "tries" | "maxTries" | "scoreLabel" | "score" | "perfect">;
  url: string;
}): string {
  const { siteName, title, result, url } = opts;
  const line = { emoji: SHARE_TIER_EMOJI[scoreTier(result)], title, score: formatResultScore(result) };
  return fitToPost([line], ([only]) => [`${siteName} random game`, only ?? "", "", url].join("\n"));
}
