import { dateForPuzzleNumber, formatResultScore, puzzleStartsAt, type PuzzleResult, scoreTier, TIER_LABELS } from "@purrhaps/core";
import { CHARACTER } from "@purrhaps/theme";
import { guestName } from "./guestName";

/** Keep digits and multilingual names intact, including in older profiles and links. */
export function withoutEmoji(text: string): string {
  return text.replace(/[#*0-9]\uFE0F?\u20E3|[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}]\uFE0F?\u200D?|[\uFE0F\u20E3]/gu, "");
}

export function playerName(player: { displayName: string; id: string; color?: string }): string {
  // Only legacy profiles carried a color. A new custom name can even match the old default.
  if (player.color && player.displayName === `Guest ${player.id.slice(0, 4).toUpperCase()}`) {
    return guestName(player.id);
  }
  return withoutEmoji(player.displayName).trim() || guestName(player.id);
}

export function groupName(group: { name: string; id: string }): string {
  return withoutEmoji(group.name).trim() || `Group ${group.id.slice(0, 4).toUpperCase()}`;
}

/** Days in a row the Purr Meter beat the mascot's line, in plain words: "Beat Mewtex 3 days in a row". */
export function beatMewtexLine(days: number): string {
  return days === 1 ? `Beat ${CHARACTER.name} last time` : `Beat ${CHARACTER.name} ${days} days in a row`;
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
