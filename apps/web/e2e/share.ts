import { expect, type Page } from "@playwright/test";

export async function sharedText(page: Page) {
  await page.evaluate(() => {
    sessionStorage.removeItem("shared");
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ text }: ShareData) => { if (text) sessionStorage.setItem("shared", text); },
    });
  });
  await page.getByRole("button", { name: "Share", exact: true }).tap();
  return page.evaluate(() => sessionStorage.getItem("shared"));
}

export async function sharedBody(page: Page) {
  const text = await sharedText(page);
  // Strip only the host header and final link; cards can have multiple paragraphs.
  const body = text?.split("\n\n").slice(1, -1).join("\n\n") ?? "";
  expect(body.trim(), "Missing game card: Share failed or fell back to the score alone").not.toBe("");
  return body;
}
