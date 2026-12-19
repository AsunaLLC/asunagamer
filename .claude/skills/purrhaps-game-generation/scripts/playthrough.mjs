#!/usr/bin/env node
/**
 * Visual + structural smoke check for one or more puzzle days.
 *
 * For each day and viewport it opens /play/?n=<day> in a fresh browser
 * context, screenshots the how-to-play intro (early and mid-demo), presses
 * Start, screenshots the game, and reports:
 *   - console errors and page errors (host and game frame)
 *   - horizontal overflow inside the game frame
 *   - interactive controls smaller than 44×44 px
 *   - whether the intro and the "▶ How to play" button exist
 *
 * It does NOT play the game: write a Playwright e2e test for that. Look at
 * every screenshot it writes.
 *
 * Usage (from the repo root, after building):
 *   pnpm build:games && pnpm assemble && pnpm --filter @purrhaps/web build
 *   node scripts/serve-static.mjs apps/web/out --port 3200 &
 *   node .claude/skills/purrhaps-game-generation/scripts/playthrough.mjs --games tip-the-scale,fat-cat [--out <dir>]
 *   (or --days 3,4 for puzzle numbers; --base defaults to http://localhost:3200)
 *
 * Exit code 1 if any day has errors, overflow or a missing intro.
 */
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};
const base = opt("--base", "http://localhost:3200").replace(/\/$/, "");
const out = resolve(opt("--out", "playthrough-shots"));
const days = (opt("--days", "") || "").split(",").filter(Boolean).map(Number);
const games = (opt("--games", "") || "").split(",").filter(Boolean);
if (games.length) {
  // Days come from the queue, so look each game up in the published catalog.
  const catalog = await (await fetch(`${base}/cdn/daily/catalog.json`)).json();
  for (const id of games) {
    const entry = catalog.entries.find((e) => e.game.id === id);
    if (!entry) {
      console.error(`${id} isn't in the catalog. Is it queued, built and assembled?`);
      process.exit(2);
    }
    days.push(entry.puzzleNumber);
  }
}
if (!days.length || days.some((d) => !Number.isInteger(d) || d < 1)) {
  console.error("Pass --games <id>[,<id>] or --days <n>[,<n>]");
  process.exit(2);
}

// Playwright is a dev dependency of the web app.
const require = createRequire(resolve("apps/web/package.json"));
const { chromium } = require("@playwright/test");

const VIEWPORTS = [
  { name: "320x560", width: 320, height: 560 },
  { name: "360x740", width: 360, height: 740 },
  { name: "390x780", width: 390, height: 780 },
];

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
let failed = false;

for (const day of days) {
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    const shot = (label) => page.screenshot({ path: join(out, `day${day}-${vp.name}-${label}.png`) });

    await page.goto(`${base}/play/?n=${day}`);
    const meta = page.locator(".puzzle-meta").filter({ hasText: "·" });
    const title = ((await meta.textContent({ timeout: 15_000 }).catch(() => "")) ?? "").trim();
    const game = page.frameLocator('iframe[title="Daily puzzle"]');
    const report = { day, viewport: vp.name, title, intro: false, reopen: false, overflow: false, small: [], errors };

    try {
      const start = game.getByRole("button", { name: "Start" });
      await start.waitFor({ timeout: 15_000 });
      report.intro = await game.getByRole("dialog", { name: /^How to play/ }).isVisible();
      await page.waitForTimeout(1200);
      await shot("1-intro");
      await page.waitForTimeout(6000); // mid-demo
      await shot("2-intro-demo");
      await start.click();
      await page.waitForTimeout(600);
      await shot("3-game");
      report.reopen = await game.getByRole("button", { name: /How to play/ }).isVisible();

      const frame = page.frames().find((f) => f !== page.mainFrame());
      if (frame) {
        const probe = await frame.evaluate(() => {
          const root = document.scrollingElement ?? document.documentElement;
          const overflow = root.scrollWidth > root.clientWidth + 1;
          const small = [...document.querySelectorAll("button, [role=button], input, select, a[href]")]
            .filter((el) => {
              const r = el.getBoundingClientRect();
              const style = getComputedStyle(el);
              return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && (r.width < 44 || r.height < 44);
            })
            .map((el) => {
              const r = el.getBoundingClientRect();
              const name = el.getAttribute("aria-label") || el.textContent?.trim() || el.tagName;
              return `${name.slice(0, 24)} (${Math.round(r.width)}×${Math.round(r.height)})`;
            });
          return { overflow, small };
        });
        report.overflow = probe.overflow;
        report.small = [...new Set(probe.small)];
      }
    } catch (err) {
      errors.push(`playthrough: ${err instanceof Error ? err.message.split("\n")[0] : String(err)}`);
    }

    const bad = !report.intro || !report.reopen || report.overflow || errors.length > 0;
    failed ||= bad;
    console.log(
      `${bad ? "✗" : "✓"} ${report.title || `#${day}`} @ ${vp.name}: intro ${report.intro ? "yes" : "NO"}, ` +
        `replay button ${report.reopen ? "yes" : "NO"}, overflow ${report.overflow ? "YES" : "no"}, ` +
        `errors ${errors.length}${errors.length ? ` (${errors.slice(0, 3).join(" | ")})` : ""}`,
    );
    if (report.small.length) console.log(`    controls under 44px: ${report.small.slice(0, 8).join(", ")}${report.small.length > 8 ? ", …" : ""}`);
    await ctx.close();
  }
}

await browser.close();
console.log(`Screenshots in ${out}. Look at every one.`);
process.exit(failed ? 1 : 0);
