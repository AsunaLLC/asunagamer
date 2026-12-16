import { buildShareText, type PuzzleResult } from "@purrhaps/core";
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

export function shareNote(title: string, result: PuzzleResult, isToday: boolean): string {
  if (shareCard(title, result).fallback) {
    return isToday
      ? "Full card unavailable. You can still share your score and profile in a challenge link."
      : "Full card unavailable. You can still share your score.";
  }
  return isToday ? "Share your score and profile in a challenge link." : "";
}

export function shareResult(title: string, result: PuzzleResult, profile?: Player): Promise<ShareOutcome> {
  return share(() => buildShareText({
    siteName: SITE_NAME,
    ...shareCard(title, result),
    url: landingUrl(profile && { kind: "challenge", player: profile, score: result }),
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
