import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { type PuzzleResult, SCORE_TIERS } from "@purrhaps/core";
import { TIER_ORDER } from "@purrhaps/theme";
import { describe, expect, it } from "vitest";
import { dayTier, type SlotProgress } from "./progress";

const WEB_SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir: string, ext: RegExp, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, ext, out);
    else if (ext.test(entry.name)) out.push(full);
  }
  return out;
}

/** Extract top-level CSS rule blocks (selector + declaration body) with comments stripped. */
function cssRules(source: string): Array<{ selector: string; body: string }> {
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Array<{ selector: string; body: string }> = [];
  for (const match of clean.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    rules.push({ selector: match[1]!.trim(), body: match[2]! });
  }
  return rules;
}

function slot(n: number, overrides: Partial<PuzzleResult> | null): SlotProgress {
  const summary = {
    slot: n,
    game: { id: `game-${n}`, version: "0.1.0" },
    puzzleId: `game-${n}`,
    title: `Game ${n}`,
    maxTries: 6,
  };
  if (overrides === null) return { summary, status: "unplayed", result: null, locked: false };
  const result: PuzzleResult = {
    puzzleNumber: 1,
    slot: n,
    gameId: summary.game.id,
    outcome: "won",
    tries: 2,
    maxTries: 6,
    shareBody: "🐾",
    completedAt: "2026-12-16T00:00:00Z",
    ...overrides,
  };
  return { summary, status: result.outcome, result, locked: false };
}

describe("score-tier token consistency guard", () => {
  it("keeps theme TIER_ORDER aligned with core SCORE_TIERS", () => {
    expect(TIER_ORDER).toEqual(SCORE_TIERS);
  });

  it("wires every score tier in globals.css to its canonical --pp-tier-* tokens", () => {
    const css = fs.readFileSync(path.join(WEB_SRC, "app/globals.css"), "utf8");
    const rules = cssRules(css);

    for (const tier of SCORE_TIERS) {
      const matching = rules.filter((r) => r.selector.includes(`[data-tier="${tier}"]`));
      expect(matching.length, `missing [data-tier="${tier}"] rule in globals.css`).toBeGreaterThan(0);
      for (const rule of matching) {
        expect(rule.body).toContain(`var(--pp-tier-${tier})`);
        expect(rule.body).toContain(`var(--pp-tier-${tier}-text)`);
      }
    }
  });

  it("forbids hardcoded or non-token colours on any tier selector in apps/web CSS", () => {
    const cssFiles = walk(WEB_SRC, /\.css$/);
    const tierSelector = /data-tier|\.tier-pill|\.results-tier|\.dist-bar(?![a-z-])|\.dist-bar-(?:purrfect|great|good|cleared|missed)/;
    const colorDecl = /(?:^|[;\s])(background(?:-color)?|color)\s*:\s*([^;]+);/gi;

    for (const file of cssFiles) {
      const rel = path.relative(WEB_SRC, file);
      for (const rule of cssRules(fs.readFileSync(file, "utf8"))) {
        if (!tierSelector.test(rule.selector)) continue;
        for (const decl of rule.body.matchAll(colorDecl)) {
          const val = decl[2]!.trim();
          expect(
            val,
            `${rel}: tier rule "${rule.selector}" must use --pp-tier-* tokens (got "${val}")`,
          ).toMatch(/^var\(--pp-tier-(?:purrfect|great|good|cleared|missed)(?:-text)?\)$/);
        }
      }
    }
  });

  it("forbids inline hardcoded tier colour maps in apps/web TSX components", () => {
    const tsxFiles = walk(WEB_SRC, /\.tsx?$/).filter((f) => !f.endsWith(".test.ts"));
    const inlineTierHex = /\b(?:purrfect|great|good|cleared|missed)\s*:\s*["']#[0-9a-f]{3,6}["']/i;
    for (const file of tsxFiles) {
      const rel = path.relative(WEB_SRC, file);
      const source = fs.readFileSync(file, "utf8");
      expect(source, `${rel}: use --pp-tier-* tokens or tierColor() from @purrhaps/theme instead of raw hex tier colours`).not.toMatch(
        inlineTierHex,
      );
    }
  });

  it("uses --pp-tier-missed (never --pp-pink) for lost status pills and stamps", () => {
    const css = fs.readFileSync(path.join(WEB_SRC, "app/globals.css"), "utf8");
    for (const rule of cssRules(css)) {
      if (!/\.(?:status-pill|day-row|game-row)-lost\b/.test(rule.selector)) continue;
      expect(rule.body).toContain("var(--pp-tier-missed)");
      expect(rule.body).not.toContain("--pp-pink");
    }
  });
});

describe("dayTier", () => {
  it("returns null while any slot is unfinished", () => {
    expect(dayTier([slot(1, { score: 100, perfect: true }), slot(2, null), slot(3, null)])).toBeNull();
  });

  it("returns missed when every puzzle of the day was lost", () => {
    expect(dayTier([slot(1, { outcome: "lost", score: 0 }), slot(2, { outcome: "lost", score: 20 }), slot(3, { outcome: "lost", score: 50 })])).toBe("missed");
  });

  it("awards purrfect only when all three puzzles are purrfect", () => {
    expect(dayTier([
      slot(1, { score: 100, perfect: true }),
      slot(2, { score: 100, perfect: true }),
      slot(3, { score: 100, perfect: true }),
    ])).toBe("purrfect");

    // Two purrfects + a 99 Great averages 99.67 -> caps at 99 (Great), not Purrfect.
    expect(dayTier([
      slot(1, { score: 100, perfect: true }),
      slot(2, { score: 100, perfect: true }),
      slot(3, { score: 99, perfect: false }),
    ])).toBe("great");
  });

  it("maps mixed days to Great, Good, or Cleared by mean normalized score", () => {
    expect(dayTier([slot(1, { score: 90 }), slot(2, { score: 85 }), slot(3, { score: 80 })])).toBe("great");
    expect(dayTier([slot(1, { score: 100, perfect: true }), slot(2, { score: 80 }), slot(3, { outcome: "lost", score: 0 })])).toBe("good");
    expect(dayTier([slot(1, { score: 50 }), slot(2, { outcome: "lost", score: 0 }), slot(3, { outcome: "lost", score: 0 })])).toBe("cleared");
  });
});
