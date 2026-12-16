import { seededShuffle } from "@purrhaps/play/shuffle";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

/**
 * Six fixed rounds. In each, every item in `trio` shares the connection and
 * `odd` is the only item that doesn't.
 */
const groups = [
  { trio: ["Lynx", "Ocelot", "Serval"], odd: "Fennec", connection: "Wild cats", why: "The other three are wild cats. A fennec is a fox." },
  { trio: ["June", "April", "September"], odd: "August", connection: "Months with 30 days", why: "The other months have 30 days. August has 31." },
  { trio: ["Oslo", "Stockholm", "Copenhagen"], odd: "Bergen", connection: "Scandinavian capitals", why: "The other three are the capitals of Norway, Sweden and Denmark. Bergen is a Norwegian port." },
  { trio: ["Au", "Ag", "Cu"], odd: "Fe", connection: "Group 11 elements", why: "Gold, silver and copper are in group 11 of the periodic table. Iron is in group 8." },
  { trio: ["Civic", "Level", "Radar"], odd: "Rotorcraft", connection: "Palindromes", why: "The other words read the same backwards." },
  { trio: ["Ceres", "Pluto", "Eris"], odd: "Triton", connection: "Dwarf planets", why: "The other three are dwarf planets. Triton is a moon of Neptune." },
] as const;

/** Choices that earlier versions offered. Saved picks of them still load, and count as misses. */
const retired: Readonly<Record<number, readonly string[]>> = { 2: ["Helsinki"] };

export const count = groups.length;
/** Points needed to win. */
export const WIN_AT = 4;
/** Share marks: a paw for each misfit caught. */
export const MARKS = { caught: PAW, missed: SHARE_EMOJI.miss } as const;

export interface Round {
  choices: string[];
  odd: string;
  connection: string;
  why: string;
}

export function rounds(seed: number): Round[] {
  return groups.map(({ trio, odd, connection, why }, i) => ({
    odd, connection, why, choices: seededShuffle([...trio, odd], seed + i),
  }));
}

export function marks(seed: number, picks: readonly string[]) {
  const games = rounds(seed);
  if (picks.length > count || picks.some((pick, i) => !isChoice(games[i]!, i, pick))) {
    throw new Error("Invalid saved picks.");
  }
  return picks.map((pick, i) => pick === games[i]!.odd);
}

function isChoice(round: Round, i: number, pick: unknown) {
  return typeof pick === "string" && (round.choices.includes(pick) || (retired[i]?.includes(pick) ?? false));
}

export interface State {
  picks: string[];
  /** Whether the latest pick's answer is showing. */
  revealed: boolean;
}

export function restoreState(seed: number, saved: unknown): State {
  if (saved === null || saved === undefined) return { picks: [], revealed: false };
  const { picks, revealed } = saved as Partial<State>;
  if (!Array.isArray(picks) || typeof revealed !== "boolean"
    || (revealed && !picks.length) || (!revealed && picks.length >= count)) {
    throw new Error("Invalid saved round.");
  }
  marks(seed, picks);
  return { picks: [...picks], revealed };
}

export interface Summary {
  points: number;
  outcome: "won" | "lost";
  /** Rounds played. */
  tries: number;
  scoreLabel: string;
  /** 0..100. */
  score: number;
  perfect: boolean;
  /** Spoiler-free: one mark per round. */
  shareBody: string;
}

export function summarize(seed: number, picks: readonly string[]): Summary {
  if (picks.length !== count) throw new Error("The game is not finished.");
  const results = marks(seed, picks);
  const points = results.filter(Boolean).length;
  return {
    points,
    outcome: points >= WIN_AT ? "won" : "lost",
    tries: count,
    scoreLabel: `${points}/${count} misfits caught`,
    score: Math.round((points / count) * 100),
    perfect: points === count,
    shareBody: results.map((ok) => (ok ? MARKS.caught : MARKS.missed)).join(""),
  };
}

export interface ReviewRow extends Round {
  pick: string;
  caught: boolean;
}

/** Every played round with the player's pick, for the results review. */
export function review(seed: number, picks: readonly string[]): ReviewRow[] {
  const results = marks(seed, picks);
  return rounds(seed).slice(0, picks.length).map((round, i) => ({ ...round, pick: picks[i]!, caught: results[i]! }));
}
