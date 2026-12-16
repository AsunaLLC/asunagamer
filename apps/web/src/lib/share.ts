import { buildShareText, type PuzzleResult } from "@purrhaps/core";
import { BASE_PATH, SITE_NAME } from "./config";

export type ShareOutcome = "shared" | "copied" | "failed";

/** Share a result: native share sheet on touch devices, clipboard elsewhere. */
export async function shareResult(title: string, result: PuzzleResult): Promise<ShareOutcome> {
  const text = buildShareText({
    siteName: SITE_NAME,
    title,
    result,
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
