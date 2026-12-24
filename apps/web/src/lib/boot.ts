import { EPOCH_DATE, gameEntryPath, manifestPath, PUZZLE_TIME_ZONE } from "@purrhaps/core";
import { BASE_PATH, CDN_BASE_URL, PREMIUM_ENABLED } from "./config";

const N = 987654321;

/**
 * A tiny inline script in the <head> of every page; it acts only on the
 * landing and play pages. It starts today's manifest request while the app's
 * JavaScript is still downloading and, on the play page, that game's bundle
 * too, so the game can open the moment the page hydrates. (The landing page
 * prefetches the bundle itself after hydrating, so it doesn't compete with
 * the app's own JavaScript.) `fetchManifest` (cdn.ts) picks up the
 * response from `window.__purrhapsBoot`; nothing else depends on it, so if
 * this ever computes the wrong day the app just fetches what it needs itself.
 *
 * With Premium on, other days wait for the app: it may hold the player's own
 * copy, and the server has to know who is asking.
 *
 * The day maths mirrors `puzzleNumberAt` (packages/core/src/day.ts);
 * boot.test.ts keeps them in step.
 * Plain ES2017: it runs before any polyfills.
 */
export function bootScript(): string {
  const [manifestHead, manifestTail] = `${CDN_BASE_URL}/${manifestPath(N)}`.split(String(N));
  const config = {
    ...BOOT_DAY_CONFIG,
    lock: PREMIUM_ENABLED,
    base: BASE_PATH.replace(/\/$/, ""),
    manifest: [manifestHead, manifestTail],
    game: `${CDN_BASE_URL}/${gameEntryPath({ id: "{id}", version: "{version}" })}`,
  };
  return `(${BOOT})(${JSON.stringify(config).replace(/</g, "\\u003c")})`;
}

export const BOOT_DAY_CONFIG = { tz: PUZZLE_TIME_ZONE, epoch: Date.parse(`${EPOCH_DATE}T00:00:00Z`) };

/**
 * Source of the boot script's day maths:
 * `(BOOT_DAY_CONFIG, now, location.search, isPlayPage) => puzzleNumber | null`.
 */
export const BOOT_DAY = `function (c, now, search, play) {
  var parts = new Intl.DateTimeFormat("en-US", { timeZone: c.tz, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now);
  var get = function (type) {
    for (var i = 0; i < parts.length; i++) if (parts[i].type === type) return Number(parts[i].value);
    return NaN;
  };
  var n = Math.round((Date.UTC(get("year"), get("month") - 1, get("day")) - c.epoch) / 86400000) + 1;
  if (play) {
    var q = new URLSearchParams(search).get("n");
    if (q !== null && /^[1-9][0-9]*$/.test(q) && Number(q) <= Number.MAX_SAFE_INTEGER) {
      if (c.lock && Number(q) !== n) return null;
      n = Number(q);
    }
  }
  return n >= 1 ? n : null;
}`;

const BOOT = `function (c) {
  try {
    var path = location.pathname;
    var play = path === c.base + "/play/";
    if (!play && path !== c.base + "/") return;
    var n = (${BOOT_DAY})(c, new Date(), location.search, play);
    if (n === null) return;
    var url = c.manifest[0] + n + c.manifest[1];
    var res = fetch(url, { cache: "no-cache" });
    (window.__purrhapsBoot = window.__purrhapsBoot || {})[url] = { at: Date.now(), res: res };
    if (!play) return;
    res.then(function (r) {
      if (!r.ok) return;
      return r.clone().json().then(function (m) {
        var ps = (m && Array.isArray(m.puzzles)) ? m.puzzles : [];
        var want = Number(new URLSearchParams(location.search).get("p")) || 1;
        for (var i = 0; i < ps.length; i++) {
          var g = ps[i] && ps[i].game;
          if (!g || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(g.id) || !/^[0-9A-Za-z.+-]+$/.test(g.version)) continue;
          fetch(c.game.replace("{id}", g.id).replace("{version}", g.version), { mode: "no-cors", priority: ps[i].slot === want ? "high" : "low" });
        }
      });
    }).catch(function () {});
  } catch (e) {}
}`;
