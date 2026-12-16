import type { Page } from "@playwright/test";

export async function sharedBody(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ text }: ShareData) => { if (text) sessionStorage.setItem("shared", text); },
    });
  });
  await page.getByRole("button", { name: "Share", exact: true }).tap();
  return page.evaluate(() => sessionStorage.getItem("shared")?.split("\n\n")[1]);
}
