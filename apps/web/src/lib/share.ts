import { buildDayShareText, type DayShareEntry, dayMeter, meterShareLine, PUZZLES_PER_DAY, type PuzzleResult } from "@purrhaps/core";
import { MAX_SHARE_BODY_LENGTH } from "@purrhaps/sdk";
import { BASE_PATH, SITE_NAME } from "./config";
import { track } from "./events";

export type ShareOutcome = "shared" | "copied" | "failed";

function landingUrl(): string {
  return `${window.location.origin}${BASE_PATH.replace(/\/$/, "")}/`;
}

function containsLink(text: string): boolean {
  const normalized = text.normalize("NFKC").replace(/\p{Default_Ignorable_Code_Point}/gu, "");
  const scheme = /(?:\/\/\S|\b(?:https?|ftp|mailto|tel|javascript|data|file):\S|\bwww\.)/iu;
  const domain = /[\p{L}\p{N}][.。](?:\p{L}{2,}|xn--[\w-]+)(?![\p{L}\p{N}])/iu;
  return scheme.test(normalized) || domain.test(normalized) || /\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(normalized);
}

/** Games own the card. Only the host appends a link. */
export function publicShareBody(body: string): string | null {
  if (body.length > MAX_SHARE_BODY_LENGTH) return null;
  const text = body.replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .replace(/(?!\n)[\p{Cc}\p{Cs}\p{Bidi_Control}\u200b\ufeff]/gu, "");
  return text.trim() && !containsLink(text) ? text : null;
}

function shareCard(title: string, result: PuzzleResult) {
  const safeTitle = publicShareBody(title)?.replaceAll("\n", " ");
  const scoreLabel = result.scoreLabel ? publicShareBody(result.scoreLabel)?.replaceAll("\n", " ") : undefined;
  const body = publicShareBody(result.shareBody);
  return {
    title: safeTitle ?? "Game",
    result: { ...result, scoreLabel, shareBody: body ?? "" },
    fallback: !body || !safeTitle || (result.scoreLabel !== undefined && !scoreLabel),
  };
}

/** What sharing the day will send, said before the player taps Share. */
export function shareNote(entries: readonly DayShareEntry[]): string {
  if (entries.some((e) => shareCard(e.title, e.result).fallback)) {
    return "A full card is unavailable for one puzzle. You can still share your scores.";
  }
  return "Share your scores without revealing the answers.";
}

/** Share a finished day as one card with a plain link home. */
export function shareDay(puzzleNumber: number, entries: readonly DayShareEntry[]): Promise<ShareOutcome> {
  return share({ mode: "daily", puzzleNumber }, () => buildDayShareText({
    siteName: SITE_NAME,
    puzzleNumber,
    entries: entries.map((e) => {
      const { title, result } = shareCard(e.title, e.result);
      return { title, result };
    }),
    meterLine: meterShareLine(dayMeter(entries.map((e) => e.result), PUZZLES_PER_DAY)),
    url: landingUrl(),
  }));
}

/**
 * A spin result's share text: the game, score and tier only (no board, no
 * level), with a link to the home page rather than to the level.
 */
export function spinShareText(title: string, score: string, tierLabel: string, url: string): string {
  const safeTitle = publicShareBody(title)?.replaceAll("\n", " ") ?? "Random game";
  const safeScore = publicShareBody(score)?.replaceAll("\n", " ");
  return [`${SITE_NAME} random spin`, [safeTitle, safeScore, tierLabel].filter(Boolean).join(" · "), "Spin one yourself:", url].join("\n");
}

export function shareSpin(title: string, score: string, tierLabel: string): Promise<ShareOutcome> {
  return share({ mode: "spin" }, () => spinShareText(title, score, tierLabel, landingUrl()));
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
