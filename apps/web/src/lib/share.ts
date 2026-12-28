import { buildDayShareText, buildSpinShareText, type DayShareEntry, normalizedScore, type PuzzleResult } from "@purrhaps/core";
import { BASE_PATH, SITE_NAME } from "./config";
import { track } from "./events";

export type ShareOutcome = "shared" | "copied" | "failed";

/** Said beside the day's Share button. */
export const SHARE_NOTE = "Share your scores without revealing the answers.";

function landingUrl(): string {
  return `${window.location.origin}${BASE_PATH.replace(/\/$/, "")}/`;
}

function containsLink(text: string): boolean {
  const normalized = text.normalize("NFKC").replace(/\p{Default_Ignorable_Code_Point}/gu, "");
  const scheme = /(?:\/\/\S|\b(?:https?|ftp|mailto|tel|javascript|data|file):\S|\bwww\.)/iu;
  const domain = /[\p{L}\p{N}][.。](?:\p{L}{2,}|xn--[\w-]+)(?![\p{L}\p{N}])/iu;
  return scheme.test(normalized) || domain.test(normalized) || /\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(normalized);
}

/**
 * A game's title or result line as one line of share text, or null when it
 * can't be shared: blank, or carrying a link (only the host adds one).
 */
export function shareLine(text: string): string | null {
  const line = text.replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}\p{Zl}\p{Zp}\u200b\ufeff]/gu, " ").replace(/\s+/g, " ").trim();
  return line && !containsLink(line) ? line : null;
}

type ShareResult = Pick<PuzzleResult, "outcome" | "tries" | "maxTries" | "scoreLabel" | "score" | "perfect">;

/** The title and result line safe to share: a result line that isn't says the score instead. */
function shareable<R extends ShareResult>(title: string, result: R): { title: string; result: R } {
  const label = result.scoreLabel === undefined ? undefined : (shareLine(result.scoreLabel) ?? `Score ${normalizedScore(result)}`);
  return { title: shareLine(title) ?? "Game", result: { ...result, scoreLabel: label } };
}

/** Share a finished day as one post: the total against Mewtex, a line per puzzle, and a plain link home. */
export function shareDay(puzzleNumber: number, entries: readonly DayShareEntry[]): Promise<ShareOutcome> {
  return share({ mode: "daily", puzzleNumber }, () =>
    buildDayShareText({
      siteName: SITE_NAME,
      puzzleNumber,
      entries: entries.map((e) => shareable(e.title, e.result)),
      url: landingUrl(),
    }),
  );
}

/** Share a random game in the day's style: its tier, title and result line (never the level), and the link home. */
export function shareSpin(title: string, result: ShareResult): Promise<ShareOutcome> {
  return share({ mode: "spin" }, () => buildSpinShareText({ siteName: SITE_NAME, ...shareable(title, result), url: landingUrl() }));
}

/** Native share sheet on touch devices, clipboard elsewhere. */
async function share(where: { mode: "daily" | "spin"; puzzleNumber?: number }, buildText: () => string): Promise<ShareOutcome> {
  try {
    const text = buildText();
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ text });
      track({ ...where, name: "share" });
      return "shared";
    }
    await navigator.clipboard.writeText(text);
    track({ ...where, name: "share" });
    return "copied";
  } catch {
    // Share sheet cancelled or clipboard blocked.
    return "failed";
  }
}
