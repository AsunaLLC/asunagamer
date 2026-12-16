import { type Page } from "@playwright/test";
import { publicShareBody } from "../src/lib/share";

/** Tap a share button with the share sheet stubbed, and return the text it would send. */
export async function sharedText(page: Page, button = "Share all 3") {
  await page.evaluate(() => {
    sessionStorage.removeItem("shared");
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ text }: ShareData) => { if (text) sessionStorage.setItem("shared", text); },
    });
  });
  await page.getByRole("button", { name: button, exact: true }).tap();
  return page.evaluate(() => sessionStorage.getItem("shared"));
}

/**
 * The card today's puzzle would share. The day shares as one card once all
 * three are done, so read the saved result and apply the same filter the
 * share does.
 */
export async function sharedBody(page: Page): Promise<string> {
  // The puzzle on screen, or (on the landing page) the one finished last.
  const id = await page.locator("main[data-puzzle-id]").getAttribute("data-puzzle-id", { timeout: 1000 }).catch(() => null);
  const body = await page.evaluate((id) => {
    const results = Object.entries(JSON.parse(localStorage.getItem("dg:v3:results") ?? "{}") as Record<string, { shareBody?: string; completedAt?: string }>);
    const last = results.sort(([, a], [, b]) => (a.completedAt ?? "").localeCompare(b.completedAt ?? "")).at(-1);
    return (id ? results.find(([k]) => k === id)?.[1] : last?.[1])?.shareBody ?? "";
  }, id);
  return publicShareBody(body) ?? "";
}
