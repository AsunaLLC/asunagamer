import type { Page } from "@playwright/test";
import { publicShareBody } from "../src/lib/share";

/**
 * The share body today's puzzle would go out with. The app never shows emoji,
 * and the day shares as one card once all three are done, so read the saved
 * result and apply the same filter the share does.
 */
export async function sharedBody(page: Page): Promise<string> {
  const id = await page.locator("main[data-puzzle-id]").getAttribute("data-puzzle-id");
  const body = await page.evaluate((id) => JSON.parse(localStorage.getItem("dg:v3:results") ?? "{}")[id!]?.shareBody ?? "", id);
  return publicShareBody(body);
}
