import { buildDayShareText, type DayShareEntry } from "@purrhaps/core";
import { BASE_PATH, SITE_NAME } from "./config";

export type ShareOutcome = "shared" | "copied" | "failed";

/** Share a finished day as one card: native share sheet on touch devices, clipboard elsewhere. */
export async function shareDay(puzzleNumber: number, entries: readonly DayShareEntry[]): Promise<ShareOutcome> {
  const text = buildDayShareText({
    siteName: SITE_NAME,
    puzzleNumber,
    entries,
    url: `${window.location.origin}${BASE_PATH}/`,
  });
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ text });
      return "shared";
    }
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    // Share sheet cancelled or clipboard blocked.
    return "failed";
  }
}
