/**
 * `pnpm indexnow [origin]`: tell IndexNow (Bing, Yandex, Seznam, Naver and
 * others) that every sitemap URL changed, so ChatGPT search and Copilot, which
 * read Bing's index, see new pages sooner. Run after a production deploy.
 * Default origin https://purrhaps.io. The key is the 32-hex file in
 * apps/web/public, served at the site root; IndexNow checks it before trusting
 * the ping. Never run against staging.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PUBLIC = join(import.meta.dirname, "..", "apps", "web", "public");
const ENDPOINT = "https://api.indexnow.org/indexnow";

function findKey(dir = PUBLIC): string {
  const files = readdirSync(dir).filter((f) => /^[0-9a-f]{32}\.txt$/.test(f));
  if (files.length !== 1) throw new Error(`Expected one IndexNow key file in ${dir}, found ${files.length}`);
  const key = files[0]!.slice(0, -4);
  if (readFileSync(join(dir, files[0]!), "utf8").trim() !== key) throw new Error("IndexNow key file must contain its own name");
  return key;
}

function sitemapUrls(xml: string): string[] {
  return Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]!.trim());
}

async function main() {
  const origin = (process.argv[2] ?? "https://purrhaps.io").replace(/\/$/, "");
  const { host } = new URL(origin);
  if (host.startsWith("staging.") || host.endsWith("github.io")) throw new Error("IndexNow is for production only");
  const key = findKey();
  const keyLocation = `${origin}/${key}.txt`;
  const live = await fetch(keyLocation);
  if (!live.ok || (await live.text()).trim() !== key) throw new Error(`${keyLocation} is not live yet; deploy first`);
  const urlList = sitemapUrls(await (await fetch(`${origin}/sitemap.xml`)).text()).filter((u) => new URL(u).host === host);
  if (!urlList.length) throw new Error("The sitemap has no URLs for this host");
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key, keyLocation, urlList }),
  });
  // 200 OK and 202 Accepted (key still being checked) both mean the ping landed.
  if (response.status !== 200 && response.status !== 202) throw new Error(`IndexNow answered ${response.status}: ${await response.text()}`);
  console.log(`IndexNow ${response.status}: submitted ${urlList.length} URLs for ${host}`);
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exit(1);
});
