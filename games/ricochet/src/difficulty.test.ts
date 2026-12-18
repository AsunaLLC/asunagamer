/**
 * Depth gate (purrhaps-game-generation skill) for every Ricochet board: the
 * queued daily ones and the playtest levels in content/levels/ricochet.json.
 * Bots play the real rules with a lean copy of the physics (checked against
 * src/logic.ts below). Full numbers, with more runs, are in PLAYTEST.md.
 */
import { launch, rails, roll } from "@purrhaps/play/motion";
import { describe, expect, it } from "vitest";
import { contentKeys, layoutOf, parsePuzzle, type Puzzle, qualityProblems } from "./content";
import { bounce, FRICTION, HIT_RADIUS, initial, SHOTS, WIN_AT } from "./logic";

type Playtest = { game: string; levels: { name: string; puzzle: unknown }[] };
const [playtest] = Object.values(
  import.meta.glob<Playtest>("../../../content/levels/ricochet.json", { eager: true, import: "default" }),
);
const days = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
);
const queued = days.flatMap((d) => d.puzzles).filter((p) => p.game === "ricochet").map((p) => parsePuzzle(p.puzzle));
const boards: [string, Puzzle][] = [
  ...queued.map((p, i): [string, Puzzle] => [`queued board ${i + 1}`, p]),
  ...(playtest?.levels ?? []).map((l): [string, Puzzle] => [`playtest "${l.name}"`, parsePuzzle(l.puzzle)]),
];

/** The depth gate's skill bar: 7 of 12, the old pass line, which takes banking. */
const SKILL_BAR = 7;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Spot { x: number; y: number; lit: number }
/** One shot; `pre` is how many prints were lit before the first wall bounce. */
function shot(p: Puzzle, from: Spot, angle: number, power: number) {
  const b = { x: from.x, y: from.y, vx: 0, vy: 0 };
  launch(b, { angle, power });
  let lit = from.lit;
  let pre = -1;
  while (b.vx || b.vy) {
    roll(b, p.friction ?? FRICTION);
    const { vx, vy } = b;
    rails(b, 10, 300, 480, .98);
    if (pre < 0 && (Math.sign(b.vx) !== Math.sign(vx) || Math.sign(b.vy) !== Math.sign(vy))) pre = lit;
    for (let n = p.prints[lit]; n && Math.hypot(b.x - n.x, b.y - n.y) <= HIT_RADIUS; n = p.prints[lit]) lit++;
  }
  return { x: b.x, y: b.y, lit, pre: pre < 0 ? lit : pre };
}

function play(p: Puzzle, choose: (at: Spot) => { angle: number; power: number }) {
  let at: Spot = { ...p.start, lit: 0 };
  for (let s = 0; s < SHOTS && at.lit < 12; s++) {
    const { angle, power } = choose(at);
    at = shot(p, at, angle, power);
  }
  return at.lit;
}
const rate = (xs: number[], ok: (n: number) => boolean) => xs.filter(ok).length / xs.length;
const clamp = (n: number) => Math.max(1, Math.min(100, Math.round(n)));

/** Uniform random aim and power each shot. */
const randomBot = (p: Puzzle, r: () => number) => play(p, () => ({ angle: r() * 2 * Math.PI, power: 1 + Math.floor(r() * 100) }));
/** Aims straight at the next print with a random power that reaches it. */
const naiveBot = (p: Puzzle, r: () => number) => play(p, (at) => {
  const t = p.prints[at.lit]!;
  const need = clamp((Math.sqrt(2 * (p.friction ?? FRICTION) * Math.hypot(t.x - at.x, t.y - at.y)) - 60) / 7);
  return { angle: Math.atan2(t.y - at.y, t.x - at.x), power: need + Math.floor(r() * (101 - need)) };
});
/** Plays well but never plans a bank: only shots that light everything before touching a wall. */
const straightBot = (p: Puzzle) => play(p, (at) => {
  let best = { lit: -1, angle: 0, power: 1 };
  for (let a = 0; a < 360; a++) for (let power = 10; power <= 100; power += 10) {
    const o = shot(p, at, a * Math.PI / 180, power);
    if (o.pre === o.lit && o.lit > best.lit) best = { lit: o.lit, angle: a * Math.PI / 180, power };
  }
  return best;
});
/** A thoughtful player: imagines direct and one-bank aims at the next print, picks the best, fires with ±2° / ±6 power error. */
const plannerBot = (p: Puzzle, r: () => number) => play(p, (at) => {
  const t = p.prints[at.lit]!;
  const aims = [t, { x: 20 - t.x, y: t.y }, { x: 580 - t.x, y: t.y }, { x: t.x, y: 20 - t.y }, { x: t.x, y: 940 - t.y }]
    .map((q) => Math.atan2(q.y - at.y, q.x - at.x));
  let best = { lit: -1, angle: 0, power: 1 };
  for (const angle of aims) for (let power = 15; power <= 100; power += 5) {
    const o = shot(p, at, angle, power);
    if (o.lit > best.lit) best = { lit: o.lit, angle, power };
  }
  return { angle: best.angle + (r() * 2 - 1) * 2 * Math.PI / 180, power: clamp(best.power + (r() * 2 - 1) * 6) };
});

it("bots use the same physics as the game", () => {
  const [, p] = boards[0]!;
  const layout = layoutOf(p);
  const real = initial(layout);
  bounce(real, { angle: 1.1, power: 77 }, undefined, layout);
  const lean = shot(p, { ...p.start, lit: 0 }, 1.1, 77);
  expect([lean.x, lean.y, lean.lit]).toEqual([real.x, real.y, real.lit]);
});

it("has three named playtest boards, none of them a queued board", () => {
  expect(playtest?.game).toBe("ricochet");
  const names = playtest?.levels.map((l) => l.name) ?? [];
  expect(new Set(names).size).toBe(3);
  const used = new Set(queued.map((q) => contentKeys(q).answer));
  for (const l of playtest?.levels ?? []) expect(used.has(contentKeys(parsePuzzle(l.puzzle)).answer)).toBe(false);
});

describe.each(boards)("%s", (name, p) => {
  it("passes the quality gate: Mewtex's route lights all twelve", () => {
    expect(qualityProblems(p)).toEqual([]);
  });

  // A few thousand simulated shots; CI runs every package's tests at once.
  it("passes the depth gate", { timeout: 120_000 }, () => {
    const r = rng(11);
    // Random shots stay at the chance line: Knocked off at least 9 times in 10.
    expect(rate(Array.from({ length: 300 }, () => randomBot(p, r)), (n) => n >= WIN_AT)).toBeLessThanOrEqual(0.1);
    expect(rate(Array.from({ length: 300 }, () => naiveBot(p, r)), (n) => n >= SKILL_BAR)).toBeLessThanOrEqual(0.4);
    // Banking is necessary: without it you can't reach the skill bar.
    expect(straightBot(p)).toBeLessThan(SKILL_BAR);
    // Fair but hard (Dec 2026): a thoughtful player reaches 7 often, not always, and almost never clears all twelve.
    const planned = Array.from({ length: 40 }, () => plannerBot(p, r));
    if (process.env.SIM_TABLE) console.log(name, rate(planned, (n) => n >= SKILL_BAR));
    expect(rate(planned, (n) => n >= SKILL_BAR)).toBeGreaterThanOrEqual(0.3);
    expect(rate(planned, (n) => n === 12)).toBeLessThanOrEqual(0.1);
  });
});
