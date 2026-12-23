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
    "New build is live. Bet you can't beat it.",
    "Fresh game, zero bugs. Probably.",
    "I wrote this one at 3am. Good luck.",
    "Shipped it. Your move, human.",
    "Compiled clean on the first try. Rare.",
    "I sat on the keyboard. It made a puzzle.",
    "Tested it on the dog. He's still thinking.",
    "Peer reviewed by me. Approved by me.",
    "Ready when you are. I'll be on the shelf.",
    "This one took three naps to write.",
    "Go on. Find the bug. There isn't one.",
    "Today's build passed all my tests.",
  ],
  /** You started but didn't finish. */
  resume: [
    "Back already? Nothing moved.",
    "You came back. It didn't solve itself.",
    "Still stuck? I nap professionally.",
    "Your save file is right where you left it.",
    "Resuming session. I kept your seat warm.",
    "Picking up where you left off. Bold.",
    "Welcome back. I didn't touch anything.",
    "The puzzle missed you. I didn't.",
    "Unfinished business, I see.",
    "I paused the game. And napped twice.",
  ],
  /** You beat the game (also the in-game win title and a mostly-won day). */
  won: [
    "Huh. Must be a bug in my code.",
    "Error 418: I'm a sore loser.",
    "Fine. Patching it for tomorrow.",
    "That wasn't supposed to be possible.",
    "Filing a bug report against you.",
    "Okay. I'm adding that to the backlog.",
    "Who leaked my test cases?",
    "I'm knocking a glass off the table now.",
    "Rolling back to yesterday's build.",
    "My unit tests said that couldn't happen.",
    "Must be a race condition.",
    "Lucky. I'm checking the logs.",
    "Ugh. Fine. Take your win and go.",
    "I'm going to go sit in a box.",
    "That's a regression on my end.",
    "You solved it? I blame the compiler.",
    "Note to self: make it harder.",
    "I'm not mad. I'm refactoring.",
    "Win acknowledged. Grudgingly.",
    "Somebody revert that commit.",
  ],
  /** You ran out of lives (also the in-game loss title and a mostly-lost day). */
  lost: [
    "Works as intended.",
    "My code is fine. Never doubted it.",
    "Another one for the logs.",
    "No refunds. Try again tomorrow.",
    "Game over. I'll be napping smugly.",
    "Undefeated. Today, anyway.",
    "Scoreboard updated. In my favour.",
    "I win. Patch notes: none needed.",
    "That's a fatal error. For you.",
    "Exit code 1. Better luck tomorrow.",
    "Called it. I'm writing that down.",
    "My test cases hold. As always.",
    "Purr. That's the sound of winning.",
    "Gotcha. Tomorrow's even sneakier.",
    "Sorry. Not sorry. Mostly not sorry.",
    "I'd gloat, but I'm busy gloating.",
    "Knocked off the table. Like a cup.",
    "Nice try. My bug-free streak lives.",
    "Victory tastes like tuna.",
    "The house always wins. I'm the house.",
    "Rest up. New build drops at midnight.",
  ],
  /** Results: a Purrfect, the best a puzzle allows. Mewtex is beaten and knows it. */
  purrfect: [
    "Flawless. I'm checking the logs for cheats.",
    "Not one mistake? Rude.",
    "Perfect. I hate that.",
    "Error 404: my winning streak.",
    "Zero bugs found. In you. Annoying.",
    "Perfect run. I'm deleting my repo.",
    "I'm going to lie on your keyboard now.",
    "Flawless. Who taught you to read my code?",
    "100%. That's not in my spec.",
    "Clean sweep. I'm knocking everything over.",
    "Not a single wasted move. Suspicious.",
    "I'm rewriting tomorrow from scratch.",
    "Perfect score. My whiskers hurt.",
    "I demand a recount.",
    "Purrfect. I'm going to scream into a box.",
    "Kernel panic. You actually did it.",
    "Perfect. My ego needs a reboot.",
    "I'm filing that under impossible.",
    "Not even a typo. Unbelievable.",
    "Full marks. Going to stare at a wall now.",
  ],
  /** Results: a Great, a strong win with a slip or two. Mewtex sulks. */
  great: [
    "Almost perfect. I'll focus on the almost.",
    "One slip. I'm framing it.",
    "So close to flawless. Shame.",
    "Nearly clean. I'm logging the smudge.",
    "Great run. I'm sulking under the couch.",
    "Impressive. I hate impressive.",
    "Ninety-something percent annoying.",
    "That stung. Way more than it should.",
    "A strong build from you. Irritating.",
    "Mostly flawless. I'll take mostly.",
    "Not perfect, but my pride is dented.",
    "You found most of my bugs. Rude.",
    "My tail is twitching. Not a good sign.",
    "Well played. Don't let it go to your head.",
    "I'll be on top of the fridge, sulking.",
    "Good enough to annoy me all day.",
    "One more like that and I quit.",
    "My keycap is trembling.",
    "High score. Low mood. Mine.",
  ],
  /** Results: a Good, a win with some stumbles. Mewtex lost but got some swipes in. */
  good: [
    "You won. With some help from luck.",
    "A win. Not a pretty one.",
    "Solid. Not scary. Yet.",
    "Build passed with warnings.",
    "Fine. You win. I'm counting the misses.",
    "You got there. The scenic route.",
    "Took a few tries, but sure.",
    "Good. Not great. I'll take comfort in that.",
    "Respectable. I'm still unbothered.",
    "You won. I'm keeping the outtakes.",
    "That had some wobble in it.",
    "Half my traps worked. I'll take it.",
    "You won, but I saw every stumble.",
    "Not bad. Not purrfect either.",
    "I lost, but I got some swipes in.",
    "Ticket closed. Lots of comments, though.",
    "Green build. A few flaky tests.",
    "Victory, by a whisker or three.",
  ],
  /** Results: a pass, but only just (Cleared). Mewtex counts it as a near win. */
  scraped: [
    "Barely. I'm calling that a draw.",
    "Scraped through. I saw that.",
    "A win's a win. Technically.",
    "That counts? I'll allow it. Barely.",
    "Passed on the last test case.",
    "That was one whisker from mine.",
    "You limped across the line. I watched.",
    "Your build passed at the last second.",
    "Technically a pass. Emphasis on technically.",
    "I'll mark that a near win. For me.",
    "Squeaked by. I nearly had you.",
    "Close. Too close. My tail's still puffed.",
    "Survived on a coin flip, I see.",
    "My trap almost worked. Almost.",
    "You passed. My code was so close.",
    "Phew. For you, I mean. Not me.",
    "That was held together with tape.",
    "Pass. I'm keeping the logs, though.",
    "Some wins look like this. Messy.",
    "A pass, with a lot of red in the diff.",
  ],
  /** No game published for today yet. */
  napping: [
    "Still compiling today's game…",
    "Building… 47%. Check back soon.",
    "Writing today's game. No peeking.",
    "Zzz. Puzzle still in the oven.",
    "Asleep on the keyboard. Game soon.",
    "Today's build isn't done. Nap first.",
    "Waiting on CI. And a nap.",
    "Shh. Dreaming up today's puzzles.",
    "Merge pending. Check back later.",
    "Curled up on the server. Soon.",
  ],
  /** Something broke. */
  error: [
    "Segfault. That one's on me.",
    "Something crashed. Rebooting…",
    "I knocked the server off the table.",
    "Error 500. I'll blame the dog.",
    "Unhandled exception. Hairball, likely.",
    "Null pointer. I chased it under the sofa.",
    "My tail hit the power button. Sorry.",
    "Something broke. Try a refresh.",
    "Connection dropped. I was napping on it.",
    "That's a bug. A real one. Retrying.",
  ],
  /** After a guess, with lives to spare. */
  watch: [
    "Interesting choice.",
    "Noted. Logged. Judged.",
    "Bold move.",
    "Hmm. Keep going.",
    "I've seen worse. Not recently.",
    "Fascinating. Go on.",
    "Writing that one down.",
    "My tail just twitched.",
    "Sure. If you say so.",
    "Ooh, risky.",
    "Logged at line 42.",
    "I'm watching. Closely.",
  ],
  /** After a guess, with two lives left. */
  lowLives: [
    "Two lives left. I'm getting comfortable.",
    "Running low, human?",
    "Two left. I'm warming up the gloat.",
    "Down to two. My tail is swishing.",
    "Two lives. I can smell victory.",
    "Two left. Choose wisely.",
    "Low on lives. High on my hopes.",
    "Two lives. Ready my victory nap.",
    "Two left. Careful now.",
    "Memory low: two lives remaining.",
  ],
  /** After a guess, with one life left. */
  lastLife: [
    "Last life. No pressure.",
    "One life left. I'm watching.",
    "Final life. Make it count.",
    "One left. I've already typed my gloat.",
    "Last try. I'm not even blinking.",
    "One life. Paw hovering over the glass.",
    "Down to one. This is my favourite part.",
    "Final life. Choose carefully, human.",
    "Last chance. My whiskers are tingling.",
    "One life left. Fatal error incoming?",
  ],
  /** Watching from the perch: the first move of a puzzle. */
  firstMove: [
    "Starting there? Cute.",
    "Bold opener. Logged.",
    "Interesting first move. I'll allow it.",
    "That's your opener? Noted.",
    "Straight in. Brave.",
    "First move logged. Judging begins.",
    "Ah. So that's your plan.",
    "An opening move. How quaint.",
  ],
  /** Watching from the perch: no moves for a while. */
  idle: [
    "Take your time. I'll nap.",
    "Thinking? I'll wait. Horizontally.",
    "Still there? I'm closing my eyes.",
    "No rush. I'm stretching out.",
    "Wake me when you've got something.",
    "Thinking hard? I can hear it.",
    "I'll just rest here. On your board.",
    "Long think. Long nap. Fair trade.",
  ],
  /** Watching from the perch: a move after a nap. */
  wake: [
    "Oh. You're back. I wasn't asleep.",
    "I was resting my eyes. Go on.",
    "Hm? Yes. Watching. Always.",
    "Back from the thinking cave, I see.",
    "Finally. My whiskers went numb.",
    "Moving again? I'd almost dozed off.",
    "Ah, a move. I was not snoring.",
    "There you are. I saw nothing.",
  ],
  /** Watching from the perch: the player left the tab and came back. */
  back: [
    "You left. I counted the seconds.",
    "Back? I didn't touch anything. Much.",
    "Where'd you go? I guarded the board.",
    "Welcome back. It didn't solve itself.",
    "Looking up answers? I'm kidding. Mostly.",
    "You're back. I kept your seat warm.",
    "Gone a while. Phoning a friend?",
    "Back already? I'd just got comfy.",
  ],
  /** A fresh second puzzle, after winning the first. */
  handoffGood: [
    "Fine. This one has teeth.",
    "Enjoy that. This one won't be so kind.",
    "Lucky start. I wrote this one angrier.",
    "Okay, warm-up's over.",
    "One down. This one bites back.",
    "Cute win. Now try this.",
    "I let you have that one. Not this.",
    "Round two. I've sharpened my claws.",
  ],
  /** A fresh second puzzle, after losing the first. */
  handoffBad: [
    "That was the easy one.",
    "Shake it off. Or don't. I like this.",
    "Round two. I'm still undefeated.",
    "Fresh puzzle. Same result, I hope.",
    "Let's see if you learned anything.",
    "New puzzle. Old me. Still winning.",
    "Ready to lose again? Kidding. Mostly.",
    "Second chance. I'm still watching.",
  ],
  /** A fresh third puzzle: the last of the day. */
  finalPuzzle: [
    "Last one. I saved my best for you.",
    "Final puzzle. Make it count.",
    "One more. I've been waiting for this.",
    "Last one. My favourite. Guess why.",
    "The finale. I wrote it at 4am.",
    "Third puzzle. The boss level.",
    "Last one today. No pressure.",
    "Final round. I've cleared my schedule.",
  ],
  /** The day's Purr Meter crossed Mewtex's line. Sore loser. */
  meterBeat: [
    "You crossed my line. I'm moving it.",
    "Over the line. I demand a recount.",
    "My line, your paws. Unacceptable.",
    "You beat my score. Logging a bug.",
    "Past my line. Who approved this?",
    "Fine. Over the line. Don't gloat.",
    "That line was decorative. Mostly.",
    "You broke my line. And my heart.",
    "Line crossed. I'm raising it tomorrow.",
    "Okay, you win today. Barely. Hush.",
  ],
  /** The day ended short of Mewtex's line. Gloating. */
  meterShort: [
    "Short of my line. Delicious.",
    "So close. I love that for me.",
    "Didn't reach my line. Classic.",
    "My line stands. As designed.",
    "Not quite over. Try tomorrow.",
    "The line holds. I'll frame it.",
    "Short again. My favourite number.",
    "You missed my line. I'm purring.",
    "Line unbroken. Ship it.",
    "Almost had me. Almost.",
  ],
  /** Every puzzle of the day scored 100: the meter overflows. */
  meterPurrfect: [
    "Three hundred. I'm deleting the repo.",
    "A Purrfect day. I need a long nap.",
    "Meter full. My ego is not.",
    "All three, flawless. Who are you?",
    "Overflowed my meter. Rude.",
    "Perfect day. I'm filing a complaint.",
    "Every point. Every one. Ugh.",
    "My meter broke. So did I.",
  ],
  /** Offering to sign in. */
  signIn: [
    "Sign in. I'll remember every loss.",
    "Make an account. I keep excellent records.",
    "Sign in to sync. My memory is perfect.",
    "Back up your streak. I'll back up my gloats.",
    "Sign in and play from any device.",
    "Log in. Your stats deserve a backup.",
    "One account, every device, all my wins.",
    "Sign in. Your streak follows you around.",
    "Want your scores everywhere? Sign in.",
  ],
  /** Signed in: results sync to the account. */
  signedIn: [
    "Synced. Your losses are backed up now.",
    "Logged in. I never forget a score.",
    "Signed in. Your streak is safe with me.",
    "All synced. Every device knows now.",
    "Welcome back. Your records are in order.",
    "Account linked. Scores saved to the cloud.",
    "Synced. I've filed everything. Twice.",
    "You're in. I've already read your stats.",
    "Logged in. Your wins are backed up too.",
  ],
} as const;

export type LineKind = keyof typeof LINES;

/** Every kind of line, for tests and tools. */
export const LINE_KINDS = Object.keys(LINES) as LineKind[];

/** All of one kind's lines. */
export function linesOf(kind: LineKind): readonly string[] {
  return LINES[kind];
}

export function pickLine(kind: LineKind, seed: number): string {
  const lines = LINES[kind];
  const i = Math.abs(Math.trunc(seed)) % lines.length;
  return lines[i] ?? lines[0];
}

/** Share-grid squares for games that mark guesses as right spot / wrong spot / absent. */
export const SHARE_EMOJI = { hit: "🟪", near: "🟧", miss: "⬛" } as const;

/** Paw emoji for copied/shared result text (`shareBody`) only. For UI, use `PAW_SVG`. */
export const PAW = "🐾";
