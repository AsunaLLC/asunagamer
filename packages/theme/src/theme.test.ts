import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createWatch, MOODS, mascotSvg, pickLine, resultReaction, TIER_COLORS, TIER_ORDER, tierColor, PAW_SVG, VERDICT_COLORS, VERDICT_SVG, VERDICTS, verdictTally, WATCH_COOLDOWN_MS, watchReaction } from "./index";
import { LINE_KINDS as KINDS, linesOf } from "./voice";

function expandHex(hex: string): string {
  const clean = hex.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(clean)) {
    return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
  }
  return clean;
}

function relativeLuminance(hex: string): number {
  const full = expandHex(hex);
  const n = parseInt(full.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function parseTokensCss(...names: string[]): Map<string, string> {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const css = (names.length ? names : ["tokens.css"]).map((name) => fs.readFileSync(path.resolve(dir, name), "utf8")).join("\n");
  const raw = new Map<string, string>();
  for (const match of css.matchAll(/(--pp-[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    raw.set(match[1]!, match[2]!.trim());
  }
  const resolve = (value: string, depth = 0): string => {
    if (depth > 8) return value;
    const ref = value.match(/^var\((--pp-[a-z0-9-]+)\)$/i);
    if (!ref) return expandHex(value);
    const target = raw.get(ref[1]!);
    return target ? resolve(target, depth + 1) : value;
  };
  const resolved = new Map<string, string>();
  for (const [k, v] of raw) resolved.set(k, resolve(v));
  return resolved;
}

describe("pickLine", () => {
  it("is stable for a seed", () => {
    expect(pickLine("won", 7)).toBe(pickLine("won", 7));
  });

  it("always returns a line", () => {
    for (const kind of KINDS) {
      for (const n of [0, 1, 2, 3, 4, 5, 99, -3, 2.5]) expect(pickLine(kind, n)).not.toBe("");
    }
  });
});

describe("Mewtex's lines", () => {
  const RESULT_KINDS = new Set(["won", "lost", "purrfect", "great", "good", "scraped"]);
  const EMOJI = /(?:\p{Extended_Pictographic}|[0-9#*]\uFE0F?\u20E3|\p{Regional_Indicator}{2})/u;

  it("has enough lines of every kind that repeats are rare", () => {
    for (const kind of KINDS) {
      expect(linesOf(kind).length, kind).toBeGreaterThanOrEqual(RESULT_KINDS.has(kind) ? 15 : 8);
    }
  });

  it("fits the speech bubble at 320px, with no emoji and no repeats", () => {
    const seen = new Set<string>();
    for (const kind of KINDS) {
      for (const line of linesOf(kind)) {
        expect(line.length, line).toBeLessThanOrEqual(45);
        expect(line.trim(), line).toBe(line);
        expect(EMOJI.test(line), line).toBe(false);
        expect(seen.has(line), line).toBe(false);
        seen.add(line);
      }
    }
  });
});

describe("resultReaction", () => {
  it("sulks on every pass and stays smug on a miss, with tier-specific lines", () => {
    expect(resultReaction("purrfect", 3)).toEqual({ mood: "won", line: pickLine("purrfect", 3) });
    expect(resultReaction("great", 3)).toEqual({ mood: "won", line: pickLine("great", 3) });
    expect(resultReaction("good", 3)).toEqual({ mood: "won", line: pickLine("good", 3) });
    expect(resultReaction("cleared", 3)).toEqual({ mood: "won", line: pickLine("scraped", 3) });
    expect(resultReaction("missed", 3)).toEqual({ mood: "smug", line: pickLine("lost", 3) });
  });
});

describe("watchReaction", () => {
  it("is smug with lives to spare", () => {
    expect(watchReaction(1, 6, 1)).toEqual({ mood: "smug", line: pickLine("watch", 2) });
  });

  it("gloats when lives run low", () => {
    expect(watchReaction(4, 6, 1)).toEqual({ mood: "lost", line: pickLine("lowLives", 5) });
    expect(watchReaction(5, 6, 1)).toEqual({ mood: "lost", line: pickLine("lastLife", 6) });
  });

  it("uses only neutral watch reactions when the game declares lives: false", () => {
    for (const tries of [1, 2, 3, 4, 5]) {
      const reaction = watchReaction(tries, 6, 1, { lives: false });
      expect(reaction).toEqual({ mood: "smug", line: pickLine("watch", 1 + tries) });
    }
    expect(watchReaction(6, 6, 1, { lives: false })).toBeNull();
  });

  it("uses neutral reactions when livesLeft is null and respects explicit livesLeft counts", () => {
    expect(watchReaction(4, 6, 1, { livesLeft: null })).toEqual({ mood: "smug", line: pickLine("watch", 5) });
    expect(watchReaction(5, 6, 1, { livesLeft: null })).toEqual({ mood: "smug", line: pickLine("watch", 6) });
    expect(watchReaction(5, 6, 1, { livesLeft: 4 })).toEqual({ mood: "smug", line: pickLine("watch", 6) });
    expect(watchReaction(2, 8, 1, { livesLeft: 2 })).toEqual({ mood: "lost", line: pickLine("lowLives", 3) });
    expect(watchReaction(2, 8, 1, { livesLeft: 1 })).toEqual({ mood: "lost", line: pickLine("lastLife", 3) });
    expect(watchReaction(2, 8, 1, { livesLeft: 0 })).toBeNull();
    // Manifest lives: false suppresses lives lines even if livesLeft is sent.
    expect(watchReaction(2, 8, 1, { lives: false, livesLeft: 1 })).toEqual({ mood: "smug", line: pickLine("watch", 3) });
  });

  it("stays quiet when the game is over or tries/livesLeft are bogus", () => {
    for (const tries of [6, 7, 0, -1, 1.5, Number.NaN]) expect(watchReaction(tries, 6, 1)).toBeNull();
    for (const livesLeft of [-1, 7, 1.5, Number.NaN]) expect(watchReaction(2, 6, 1, { livesLeft })).toBeNull();
  });
});

describe("mascotSvg", () => {
  it("draws every mood as a distinct decorative svg", () => {
    for (const mood of MOODS) {
      const svg = mascotSvg(mood);
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).toContain('aria-hidden="true"');
    }
    expect(new Set(MOODS.map(mascotSvg)).size).toBe(MOODS.length);
  });
});

describe("tierColor and score-tier tokens", () => {
  it("defines distinct colours for every tier in descending order", () => {
    expect(TIER_ORDER).toEqual(["purrfect", "great", "good", "cleared", "missed"]);
    const bgs = TIER_ORDER.map((t) => tierColor(t).bg);
    expect(new Set(bgs).size).toBe(TIER_ORDER.length);
    for (const tier of TIER_ORDER) {
      expect(tierColor(tier)).toBe(TIER_COLORS[tier]);
      expect(tierColor(tier).bgVar).toBe(`var(--pp-tier-${tier})`);
      expect(tierColor(tier).textVar).toBe(`var(--pp-tier-${tier}-text)`);
    }
  });

  it("meets WCAG AA (>= 4.5:1) contrast for text on every tier fill", () => {
    for (const tier of TIER_ORDER) {
      const { bg, text } = tierColor(tier);
      expect(contrastRatio(bg, text), `${tier} (${text} on ${bg})`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps tokens.css --pp-tier-* definitions in sync with TIER_COLORS", () => {
    const tokens = parseTokensCss();
    for (const tier of TIER_ORDER) {
      const swatch = tierColor(tier);
      expect(tokens.get(`--pp-tier-${tier}`)).toBe(expandHex(swatch.bg));
      expect(tokens.get(`--pp-tier-${tier}-text`)).toBe(expandHex(swatch.text));
    }
  });
});

describe("verdict colours (right and wrong)", () => {
  it("keeps verdict.css in sync with VERDICT_COLORS", () => {
    const tokens = parseTokensCss("tokens.css", "verdict.css");
    for (const v of VERDICTS) {
      const swatch = VERDICT_COLORS[v];
      expect(tokens.get(`--pp-${v}`)).toBe(expandHex(swatch.bg));
      expect(tokens.get(`--pp-${v}-text`)).toBe(expandHex(swatch.text));
      expect(tokens.get(`--pp-${v}-soft`)).toBe(expandHex(swatch.soft));
      expect(tokens.get(`--pp-${v}-word`)).toBe(expandHex(swatch.word));
    }
  });

  it("meets WCAG AA for text on a fill and ink on a tint", () => {
    for (const v of VERDICTS) {
      const swatch = VERDICT_COLORS[v];
      expect(contrastRatio(swatch.bg, swatch.text)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(swatch.soft, "#2a1b3d")).toBeGreaterThanOrEqual(4.5);
      for (const page of ["#fff3dc", "#fffaf0", swatch.soft]) expect(contrastRatio(swatch.word, page), `${v} word on ${page}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("draws every mark at 3:1 or better on the page", () => {
    for (const v of ["right", "wrong", "close"] as const) {
      for (const page of ["#fff3dc", "#fffaf0"]) expect(contrastRatio(VERDICT_COLORS[v].bg, page)).toBeGreaterThanOrEqual(3);
    }
  });

  // Right is the brand purple paw by choice; wrong and close must never read as a tier.
  it("keeps wrong and close clear of every score-tier colour", () => {
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(expandHex(hex).slice(i, i + 2), 16));
    for (const v of ["wrong", "close"] as const) {
      for (const t of TIER_ORDER) {
        const [a, b] = [rgb(VERDICT_COLORS[v].bg), rgb(TIER_COLORS[t].bg)];
        expect(Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)).toBeGreaterThan(80);
      }
    }
  });

  it("marks right with the paw and gives every verdict its own icon", () => {
    expect(VERDICT_SVG.right).toBe(PAW_SVG);
    expect(new Set(VERDICTS.map((v) => VERDICT_SVG[v])).size).toBe(VERDICTS.length);
  });

  it("reads a row of marks aloud", () => {
    expect(verdictTally(["right", "right", "wrong"], 6)).toBe("2 right, 1 wrong, 3 to go");
    expect(verdictTally(["right", "close", "right", "close", "wrong", "right"])).toBe("3 right, 2 close, 1 wrong");
    expect(verdictTally(["right", "skipped"])).toBe("1 right, 0 wrong, 1 skipped");
    expect(verdictTally([], 3)).toBe("0 right, 0 wrong, 3 to go");
  });
});

describe("createWatch", () => {
  const guess = (tries: number, maxTries = 6, options?: { lives?: boolean; livesLeft?: number | null }) =>
    ({ kind: "guess", tries, maxTries, ...(options ? { options } : {}) }) as const;

  it("always speaks on the first move, then keeps quiet within the cooldown", () => {
    const watch = createWatch(7);
    expect(watch.react(guess(1), 0)).toEqual({ mood: "smug", line: pickLine("firstMove", 7) });
    expect(watch.react(guess(2), 1000)).toEqual({ mood: "smug", line: null });
    expect(watch.react(guess(3), WATCH_COOLDOWN_MS)).toEqual({ mood: "smug", line: pickLine("watch", 8) });
  });

  it("always speaks when lives run low, cooldown or not", () => {
    const watch = createWatch(0);
    watch.react(guess(1), 0);
    expect(watch.react(guess(4), 10)).toEqual({ mood: "lost", line: pickLine("lowLives", 1) });
    expect(watch.react(guess(5), 20)).toEqual({ mood: "lost", line: pickLine("lastLife", 2) });
    expect(watch.react(guess(2, 8, { livesLeft: 1 }), 30)).toEqual({ mood: "lost", line: pickLine("lastLife", 3) });
  });

  it("never mentions lives in a game without them", () => {
    const watch = createWatch(0);
    watch.react(guess(1, 6, { lives: false }), 0);
    for (let tries = 2; tries < 6; tries++) {
      const r = watch.react(guess(tries, 6, { lives: false }), tries * WATCH_COOLDOWN_MS);
      expect(r?.mood).toBe("smug");
      expect(linesOf("watch")).toContain(r?.line);
    }
  });

  it("ignores out-of-range guesses", () => {
    const watch = createWatch(0);
    for (const tries of [0, 6, 1.5, Number.NaN]) expect(watch.react(guess(tries), 0)).toBeNull();
    expect(watch.react(guess(2, 8, { livesLeft: 0 }), 0)).toBeNull();
  });

  it("naps, wakes and notices the player coming back", () => {
    const watch = createWatch(3);
    expect(watch.react({ kind: "idle" }, 0)).toEqual({ mood: "napping", line: pickLine("idle", 3) });
    expect(watch.react({ kind: "wake" }, 10)).toEqual({ mood: "smug", line: pickLine("wake", 4) });
    expect(watch.react({ kind: "back" }, 20)).toEqual({ mood: "smug", line: pickLine("back", 5) });
  });

  it("opens puzzle 2 by how puzzle 1 went, and puzzle 3 as the finale", () => {
    expect(createWatch(1).react({ kind: "open", slot: 2, previousWon: true }, 0)?.line).toBe(pickLine("handoffGood", 1));
    expect(createWatch(1).react({ kind: "open", slot: 2, previousWon: false }, 0)?.line).toBe(pickLine("handoffBad", 1));
    expect(createWatch(1).react({ kind: "open", slot: 3, previousWon: null }, 0)?.line).toBe(pickLine("finalPuzzle", 1));
    expect(createWatch(1).react({ kind: "open", slot: 1, previousWon: null }, 0)).toBeNull();
  });
});
