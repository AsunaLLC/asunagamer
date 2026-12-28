import { type Page } from "@playwright/test";

/** Tap a share button with the share sheet stubbed, and return the text it would send. */
export async function sharedText(page: Page, button = "Share score") {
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
 * The card the game sent with its result (`shareBody`), read from the saved
 * result. Games still send one, but the host's share text never includes it:
 * the day and random-game shares are built from tiers and result lines.
 */
export async function sharedBody(page: Page): Promise<string> {
  // The puzzle on screen, or (on the landing page) the one finished last.
  const id = await page.locator("main[data-puzzle-id]").getAttribute("data-puzzle-id", { timeout: 1000 }).catch(() => null);
  const body = await page.evaluate((id) => {
    const results = Object.entries(JSON.parse(localStorage.getItem("dg:v3:results") ?? "{}") as Record<string, { shareBody?: string; completedAt?: string }>);
    const last = results.sort(([, a], [, b]) => (a.completedAt ?? "").localeCompare(b.completedAt ?? "")).at(-1);
    return (id ? results.find(([k]) => k === id)?.[1] : last?.[1])?.shareBody ?? "";
  }, id);
  return body;
}
