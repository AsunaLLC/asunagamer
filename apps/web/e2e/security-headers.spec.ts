import { expect, test } from "./fixtures";
import { FROZEN_NOW } from "./queue";

test("static pages and game frames have the enforced security policy", async ({ page, request }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/violates the following Content Security Policy|Refused to (?:execute|load|frame|connect)/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  const home = await page.goto("/");
  expect(home?.headers()["strict-transport-security"]).toBe("max-age=31536000");
  expect(home?.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  expect(home?.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const manifest = await (await request.get("/cdn/daily/1/manifest.json")).json();
  const game = manifest.puzzles[0].game;
  const frame = await request.get(`/cdn/games/${game.id}/${game.version}/index.html`);
  expect(frame.headers()["access-control-allow-origin"]).toBe("*");
  expect(frame.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  expect(frame.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
  await page.goto("/play/?n=1&p=1");
  await expect(page.locator("iframe")).toBeVisible();
  await expect(page.frameLocator("iframe").locator("body")).not.toBeEmpty();
  expect(violations).toEqual([]);
});
