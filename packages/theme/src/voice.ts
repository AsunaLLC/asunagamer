/**
 * Mewtex's voice. Mewtex wrote today's game and is smug about it: delighted
 * when you struggle, a sore loser when you win.
 *
 * Lines are picked from a number (the puzzle number, plus tries for in-game
 * reactions), never at random, so a result reads the same on every visit and
 * server and client always agree.
 */

const LINES = {
  /** Before you play: the daily challenge. */
  dare: [
    "New build is live. Bet you can't beat it in four.",
    "Fresh game, zero bugs. Probably.",
    "I wrote this one at 3am. Good luck.",
    "Shipped it. Your move, human.",
  ],
  /** You started but didn't finish. */
  resume: [
    "Back already? Your lives are right where you left them.",
    "You came back. The game didn't solve itself.",
    "Still stuck? I can wait. I nap professionally.",
  ],
  /** You beat the game. */
  won: [
    "Huh. Must be a bug in my code.",
    "Error 418: I'm a sore loser.",
    "Fine. Patching it for tomorrow.",
    "That wasn't supposed to be possible.",
  ],
  /** You ran out of lives. */
  lost: ["Works as intended.", "Skill issue. Mine is fine.", "Another one for the logs.", "No refunds. Try again tomorrow."],
  /** Results: a Purrfect, the best a puzzle allows. Mewtex is beaten and knows it. */
  purrfect: [
    "Flawless. I'm checking the logs for cheats.",
    "Not one mistake? Rude.",
    "Perfect. I hate that.",
    "Error 404: my winning streak.",
  ],
  /** Results: a pass, but only just (Cleared). Mewtex counts it as a near win. */
  scraped: ["Barely. I'm calling that a draw.", "Scraped through. I saw that.", "A win's a win. Technically."],
  /** No game published for today yet. */
  napping: ["Still compiling today's game…", "Building… 47%. Check back soon.", "Writing today's game. No peeking."],
  /** Something broke. */
  error: ["Segfault. That one's on me.", "Something crashed. Rebooting…"],
  /** After a guess, with lives to spare. */
  watch: ["Interesting choice.", "Noted. Logged. Judged.", "Bold move.", "Hmm. Keep going.", "I've seen worse. Not recently."],
  /** After a guess, with two lives left. */
  lowLives: ["Two lives left. I'm getting comfortable.", "Running low, human?"],
  /** After a guess, with one life left. */
  lastLife: ["Last life. No pressure.", "One life left. I'm watching."],
  /** Offering to sign in. */
  signIn: [
    "Sign in and I'll remember every loss. On every device.",
    "Make an account. I keep excellent records.",
  ],
  /** Signed in: results sync to the account. */
  signedIn: ["Synced. Your losses are backed up now.", "Logged in. I never forget a score."],
} as const;

export type LineKind = keyof typeof LINES;

export function pickLine(kind: LineKind, seed: number): string {
  const lines = LINES[kind];
  const i = Math.abs(Math.trunc(seed)) % lines.length;
  return lines[i] ?? lines[0];
}

/** Share-grid squares for games that mark guesses as right spot / wrong spot / absent. */
export const SHARE_EMOJI = { hit: "🟪", near: "🟧", miss: "⬛" } as const;

/** Paw emoji for copied/shared result text (`shareBody`) only. For UI, use `PAW_SVG`. */
export const PAW = "🐾";
