import { dateForPuzzleNumber, formatResultScore, puzzleStartsAt, type PuzzleResult, scoreTier, TIER_LABELS } from "@purrhaps/core";

/** Keep digits and multilingual names intact, including in older profiles. */
export function withoutEmoji(text: string): string {
  return text.replace(/[#*0-9]\uFE0F?\u20E3|[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}]\uFE0F?\u200D?|[\uFE0F\u20E3]/gu, "");
}

/** A result's line in today's words (see `formatResultScore`), without emoji. */
export function displayScore(result: PuzzleResult): string {
  return formatResultScore({ ...result, scoreLabel: withoutEmoji(result.scoreLabel ?? "") });
}

/** A result pill's text: the tier its colour stands for, then the line ("Great · Score 96"). */
export function tierLine(result: PuzzleResult): string {
  return `${TIER_LABELS[scoreTier(result)]} · ${displayScore(result)}`;
}

/** "Wed, Dec 16": the (Pacific) calendar date a puzzle belongs to. */
export function formatPuzzleDate(puzzleNumber: number): string {
  return new Date(`${dateForPuzzleNumber(puzzleNumber)}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** When puzzle `n` unlocks in the player's own time zone, e.g. "4:00 PM". Browser only. */
export function formatLocalUnlockTime(puzzleNumber: number): string {
  return puzzleStartsAt(puzzleNumber).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
