import { buildDayShareText, type DayShareEntry, dayMeter, meterShareLine, PUZZLES_PER_DAY, type PuzzleResult } from "@purrhaps/core";
import { MAX_SHARE_BODY_LENGTH } from "@purrhaps/sdk";
import { containsLink, encodeLink, type Group, type Player, type SocialLink } from "../social/links";
import { BASE_PATH, SITE_NAME } from "./config";

export type ShareOutcome = "shared" | "copied" | "failed";

function landingUrl(link?: SocialLink): string {
  return `${window.location.origin}${BASE_PATH.replace(/\/$/, "")}/${link ? encodeLink(link) : ""}`;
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
export function shareNote(entries: readonly DayShareEntry[], isToday: boolean): string {
  if (entries.some((e) => shareCard(e.title, e.result).fallback)) {
    return isToday
      ? "A full card is unavailable for one puzzle. You can still share your scores and profile in a challenge link."
      : "A full card is unavailable for one puzzle. You can still share your scores.";
  }
  return isToday ? "Share your scores and profile in a challenge link." : "";
}

/**
 * Share a finished day as one card. With a profile (today's puzzles only),
 * the link is a challenge carrying the day's scores.
 */
export function shareDay(puzzleNumber: number, entries: readonly DayShareEntry[], profile?: Player): Promise<ShareOutcome> {
  return share(() => buildDayShareText({
    siteName: SITE_NAME,
    puzzleNumber,
    entries: entries.map((e) => {
      const { title, result } = shareCard(e.title, e.result);
      return { title, result };
    }),
    meterLine: meterShareLine(dayMeter(entries.map((e) => e.result), PUZZLES_PER_DAY)),
    url: landingUrl(profile && { kind: "challenge", player: profile, scores: entries.map((e) => e.result) }),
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
  return share(() => spinShareText(title, score, tierLabel, landingUrl()));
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
