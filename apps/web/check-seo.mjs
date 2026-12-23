import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { createServer } from "node:http";
import { chromium } from "@playwright/test";
import { createStaticHandler } from "../../scripts/serve-static.mjs";

// Run from apps/web after export. Pass a deployed base URL to check the edge instead.
const staging = process.argv.includes("--staging");
const prefix = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const origin = "https://purrhaps.io";
const paths = ["/", "/how-to-play/", "/games/", "/play/", "/spin/", "/privacy/", "/terms/"];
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
  // Each robots.txt group: its user agents and its rules.
  const groups = robots.split(/\n\s*\n/).map((block) => {
    const lines = block.split("\n").map((line) => line.split("#")[0].trim()).filter(Boolean);
    const values = (field) => lines.filter((l) => l.toLowerCase().startsWith(`${field}:`)).map((l) => l.slice(field.length + 1).trim());
    return { agents: values("user-agent"), allow: values("allow"), disallow: values("disallow") };
  }).filter((g) => g.agents.length);
  const groupOf = (agent) => groups.find((g) => g.agents.some((a) => a.toLowerCase() === agent.toLowerCase()));
  const aiCrawlers = ["OAI-SearchBot", "ChatGPT-User", "GPTBot", "PerplexityBot", "Perplexity-User", "ClaudeBot",
    "Claude-SearchBot", "Google-Extended", "Applebot-Extended", "Bingbot", "CCBot"];
  assert.deepEqual(groupOf("*"), { agents: ["*"], allow: ["/"], disallow: ["/cdn/"] });
  for (const bot of aiCrawlers) {
    // Search engines follow the * group on staging, so they can read its noindex tags.
    if (staging && bot === "Bingbot") {
      assert.equal(groupOf(bot), undefined);
      continue;
    }
    const group = groupOf(bot);
    assert.ok(group, `robots.txt names ${bot}`);
    if (staging) assert.deepEqual([group.allow, group.disallow], [[], ["/"]], `${bot} is shut out of staging`);
    else assert.deepEqual([group.allow, group.disallow], [["/"], ["/cdn/"]], `${bot} may crawl everything but /cdn/`);
  }
  if (staging) assert.doesNotMatch(robots, /^Sitemap:/im);
  else assert.ok(robots.includes(`Sitemap: ${origin}/sitemap.xml`));

  // The IndexNow key, served at the root and containing its own name.
  const [keyFile] = readdirSync("public").filter((f) => /^[0-9a-f]{32}\.txt$/.test(f));
  assert.ok(keyFile, "IndexNow key file");
  assert.equal((await (await get(`/${keyFile}`)).text()).trim(), keyFile.slice(0, -4));

  // llms.txt: a summary with production links, never daily content.
  const llms = await (await get("/llms.txt")).text();
  assert.match(llms, /^# Purrhaps\n\n> /);
  for (const path of ["/", "/how-to-play/", "/play/", "/games/", "/spin/"]) assert.ok(llms.includes(`(${origin}${path})`), `llms.txt links ${path}`);
  assert.doesNotMatch(llms, /\/cdn\/|daily\/\d|answer:/i);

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
      // The FAQ is open on the page and its JSON-LD repeats it word for word.
      const shown = await page.locator(".faq > div").evaluateAll((nodes) =>
        nodes.map((node) => [node.querySelector("dt").textContent, node.querySelector("dd").textContent]));
      assert.ok(shown.length >= 5, "FAQ on the landing page");
      assert.ok(await page.locator(".about").isVisible());
      assert.equal(await page.locator(".about details").count(), 0);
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
      assert.equal(site["@id"], `${origin}/#website`);
      assert.equal(game.isPartOf["@id"], site["@id"]);
      assert.match(game.disambiguatingDescription, /purrhaps\.io/);
      for (const entity of [site, game]) {
        assert.equal(entity.url, origin + "/");
        assert.equal(entity.publisher["@id"], publisher["@id"]);
      }
      const faq = entities.get("FAQPage");
      assert.equal(faq["@id"], `${origin}/#faq`);
      assert.equal(faq.about["@id"], game["@id"]);
      assert.deepEqual(faq.mainEntity.map((q) => {
        assert.equal(q["@type"], "Question");
        assert.equal(q.acceptedAnswer["@type"], "Answer");
        return [q.name, q.acceptedAnswer.text];
      }), shown);
    }
    if (path === "/how-to-play/") {
      // Every game's rules, open on the page, matching the ItemList; never a level or a day.
      const { games } = await (await get("/cdn/levels/catalog.json")).json();
      const blocks = await page.locator(".guide-game").evaluateAll((nodes) =>
        nodes.map((node) => ({ id: node.id, title: node.querySelector("h3").textContent, text: node.innerText })));
      assert.deepEqual(blocks.map((b) => b.title).sort(), games.map((g) => g.title).sort());
      for (const block of blocks) assert.ok(block.text.length > 120, `${block.title} has its rules`);
      assert.equal(await page.locator("main details").count(), 0);
      const list = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
      assert.equal(list["@type"], "ItemList");
      assert.deepEqual(list.itemListElement.map((item) => [item.name, item.url]),
        blocks.map((b) => [b.title, `${origin}/how-to-play/#${b.id}`]));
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
