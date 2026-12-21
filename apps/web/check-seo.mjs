import assert from "node:assert/strict";
import { createServer } from "node:http";
import { chromium } from "@playwright/test";
import { createStaticHandler } from "../../scripts/serve-static.mjs";

// Run from apps/web after export. Pass a deployed base URL to check the edge instead.
const staging = process.argv.includes("--staging");
const prefix = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const origin = "https://purrhaps.io";
const paths = ["/", "/games/", "/play/", "/spin/", "/privacy/", "/terms/"];
const remote = process.argv.slice(2).find((arg) => arg.startsWith("https://"));
const browser = await chromium.launch();
const server = createServer(createStaticHandler({ dir: "out", base: prefix }));
try {
  if (!remote) await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = remote?.replace(/\/$/, "") ?? `http://127.0.0.1:${server.address().port}${prefix}`;
  const page = await browser.newPage({ javaScriptEnabled: false });
  const get = async (path) => {
    const response = await page.request.get(base + path);
    assert.equal(response.status(), 200, path);
    return response;
  };
  const robots = await (await get("/robots.txt")).text();
  const xml = await (await get("/sitemap.xml")).text();
  const locations = await page.evaluate((text) => {
    const doc = new DOMParser().parseFromString(text, "application/xml");
    if (doc.documentElement.localName !== "urlset") throw Error("Invalid sitemap");
    return Array.from(doc.querySelectorAll("loc"), (node) => node.textContent);
  }, xml);
  assert.deepEqual(locations.sort(), staging ? [] : paths.map((path) => origin + path).sort());
  if (staging) assert.doesNotMatch(robots, /^Sitemap:/im);
  else {
    assert.ok(robots.includes(`Sitemap: ${origin}/sitemap.xml`));
    assert.match(robots, /User-agent: \*\s+Allow: \/\s+Disallow: \/cdn\//i);
    assert.doesNotMatch(robots, /^Disallow:\s*\/\s*$/im);
  }

  const titles = new Set();
  const descriptions = new Set();
  const links = new Set();
  for (const path of [...paths, "/auth/callback/"]) {
    const response = await page.goto(base + path, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200, path);
    assert.equal(page.url(), base + path);
    const meta = (name) => page.locator(`meta[name="${name}"],meta[property="${name}"]`).getAttribute("content", { timeout: 2000 });
    const directives = await page.locator('meta[name="robots"]').evaluateAll((nodes) => nodes.map((n) => n.content).join(","));
    const excluded = staging || path === "/auth/callback/";
    assert.equal(/noindex/i.test(directives), excluded, path);
    if (excluded) {
      assert.equal(await page.locator('link[rel="canonical"]').count(), 0);
      continue;
    }
    assert.doesNotMatch(response.headers()["x-robots-tag"] ?? "", /noindex/i);
    assert.equal(await page.locator("h1").count(), 1, path);
    const title = await page.title();
    const description = await meta("description");
    assert.ok(title && description, path);
    titles.add(title);
    descriptions.add(description);
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), origin + path);
    assert.equal(await meta("og:url"), origin + path);
    assert.equal(await meta("twitter:card"), "summary_large_image");
    for (const key of ["og", "twitter"]) {
      assert.equal(await meta(`${key}:title`), title);
      assert.equal(await meta(`${key}:description`), description);
      assert.equal(await meta(`${key}:image`), `${origin}/share.png`);
      assert.ok(await meta(`${key}:image:alt`));
    }
    for (const href of await page.evaluate(() => Array.from(document.links, (a) => a.href))) links.add(href);
    if (path === "/") {
      assert.match(await page.innerText("main"), /three free puzzles/);
      const data = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
      assert.equal(data["@context"], "https://schema.org");
      const entities = new Map(data["@graph"].map((node) => [node["@type"], node]));
      const publisher = entities.get("Organization");
      const site = entities.get("WebSite");
      const game = entities.get("VideoGame");
      assert.equal(publisher.name, "Asuna LLC");
      assert.equal(publisher["@id"], `${origin}/#publisher`);
      assert.equal(game["@id"], `${origin}/#game`);
      assert.equal(game.description, description);
      assert.equal(game.image, `${origin}/share.png`);
      assert.equal(site.mainEntity["@id"], game["@id"]);
      for (const entity of [site, game]) {
        assert.equal(entity.url, origin + "/");
        assert.equal(entity.publisher["@id"], publisher["@id"]);
      }
    }
    if (path === "/games/") {
      const { games } = await (await get("/cdn/levels/catalog.json")).json();
      const entries = await page.locator(".game-guide dl > div").evaluateAll((nodes) =>
        nodes.map((node) => [node.querySelector("dt").textContent, node.querySelector("dd").textContent]));
      assert.deepEqual(entries.sort(), games.map(({ title, tagline }) => [title, tagline]).sort());
    }
  }
  if (!staging) {
    assert.equal(titles.size, paths.length);
    assert.equal(descriptions.size, paths.length);
    for (const path of paths) assert.ok(links.has(base + path), `Missing static link to ${path}`);
    const image = await get("/share.png");
    assert.match(image.headers()["content-type"], /^image\/png/);
    const png = await image.body();
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  }
  console.log(`SEO passed: ${base} (${locations.length} sitemap URLs, ${titles.size} unique indexable titles)`);
} finally {
  server.close();
  await browser.close();
}
