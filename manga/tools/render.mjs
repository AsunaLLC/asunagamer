// Render a chapter's page specs to 1600x2400 PNGs.
//   node manga/tools/render.mjs <chapterDir> [page ...]      (default: every <chapterDir>/pages/*.js)
// Writes <chapterDir>/export/page-<N>.png. Browser: $CHROME_PATH, else Playwright's installed
// Chromium, else the system Chrome channel.
import { chromium } from 'playwright-core'
import { readdirSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [dir, ...want] = process.argv.slice(2)
if (!dir) { console.error('usage: node manga/tools/render.mjs <chapterDir> [page ...]'); process.exit(2) }
const chapter = resolve(dir)
const pages = want.length ? want : readdirSync(join(chapter, 'pages')).filter(f => f.endsWith('.js'))
  .map(f => f.slice(0, -3)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
mkdirSync(join(chapter, 'export'), { recursive: true })

const args = ['--allow-file-access-from-files']
async function launch() {
  if (process.env.CHROME_PATH) return chromium.launch({ executablePath: process.env.CHROME_PATH, args })
  try { return await chromium.launch({ args }) } catch (e) {
    try { return await chromium.launch({ channel: 'chrome', args }) } catch {
      console.error('No browser found. Run `pnpm --dir manga/tools exec playwright-core install chromium-headless-shell` or set CHROME_PATH.')
      throw e
    }
  }
}
const browser = await launch()
const page = await browser.newPage({ viewport: { width: 1600, height: 2400 }, deviceScaleFactor: 1 })
page.on('console', m => console.log('console:', m.text()))
page.on('pageerror', e => console.log('pageerror:', e.message))
let failed = 0
for (const p of pages) {
  const url = pathToFileURL(join(import.meta.dirname, 'page.html')).href +
    '?ch=' + encodeURIComponent(pathToFileURL(chapter).href + '/') + '&p=' + encodeURIComponent(p)
  await page.goto(url)
  await page.waitForFunction(() => document.body.dataset.ready || document.body.dataset.error, null, { timeout: 60000 })
  const err = await page.evaluate(() => document.body.dataset.error)
  if (err) { console.log(p, 'ERROR', err); failed++; continue }
  await page.locator('#page').screenshot({ path: join(chapter, 'export', `page-${p}.png`) })
  console.log('rendered', p)
}
await browser.close()
process.exit(failed ? 1 : 0)
