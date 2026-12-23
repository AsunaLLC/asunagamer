import { expect, test } from "./fixtures";

test.use({ viewport: { width: 320, height: 560 }, hasTouch: true, isMobile: true });

test("an unknown URL shows the 404 page with Mewtex and one way home, without jumping", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
        if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  const res = await page.goto("/no/such/page/");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  const art = page.getByRole("img", { name: /Mewtex/ });
  await expect(art).toBeVisible();
  await expect.poll(() => art.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThanOrEqual(0.01);

  await page.getByRole("link", { name: "Go to today’s puzzles" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("the web app manifest and icons are linked and load", async ({ page, request }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await request.get(href!)).json();
  expect(manifest).toMatchObject({ name: "Purrhaps", display: "standalone", start_url: "/", scope: "/" });
  const purposes = manifest.icons.map((i: { purpose: string }) => i.purpose);
  expect(purposes).toEqual(expect.arrayContaining(["any", "maskable"]));
  const links = [
    ...manifest.icons.map((i: { src: string }) => i.src),
    await page.locator('link[rel="apple-touch-icon"]').getAttribute("href"),
    ...(await page.locator('link[rel="icon"]').evaluateAll((els) => els.map((e) => e.getAttribute("href")))),
  ];
  for (const link of links) expect((await request.get(link!)).status(), link!).toBe(200);
});
