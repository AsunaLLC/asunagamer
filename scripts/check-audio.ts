/**
 * Games ask the host for sound; they never make their own. The host owns the
 * one mute switch, the volume and the palette (`@purrhaps/theme/sound`), so a
 * game that opened its own audio would ignore the player's settings.
 *
 * Fails on `AudioContext`, `webkitAudioContext`, `new Audio(`, `<audio` or
 * `<video` in games/*\/src and the shared game packages. The one exception is
 * Biscuit Beat: a rhythm game times its beat on its own audio clock, and it
 * follows the player's switch through `soundEffectsOn` / `onSoundChange`.
 *
 * Usage: pnpm lint:audio
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCAN = ["games", "packages/play/src", "packages/game-kit/src"];
const SKIP_DIRS = new Set(["node_modules", "dist", ".turbo"]);
const EXTENSIONS = /\.(?:ts|html)$/;
/** Games allowed their own audio, with the reason in the header above. */
const ALLOWED = new Set(["games/biscuit-beat"]);
const PATTERN = /\b(?:webkitAudioContext|AudioContext|OfflineAudioContext)\b|\bnew\s+Audio\s*\(|<(?:audio|video)\b/;

function* files(dir: string): Generator<string> {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* files(full);
    else if (EXTENSIONS.test(entry.name) && !entry.name.endsWith(".test.ts")) yield full;
  }
}

const problems: string[] = [];
for (const scan of SCAN) {
  const base = path.join(ROOT, scan);
  if (!fs.existsSync(base)) continue;
  for (const file of files(base)) {
    const rel = path.relative(ROOT, file).split(path.sep).join("/");
    if ([...ALLOWED].some((game) => rel.startsWith(`${game}/`))) continue;
    fs.readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        if (PATTERN.test(line) && !/^\s*(?:\/\/|\*)/.test(line)) problems.push(`${rel}:${i + 1}: ${line.trim()}`);
      });
  }
}

if (problems.length) {
  console.error("Games must not play audio themselves. Call playSound(cue) from @purrhaps/sdk/game instead:\n");
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log("lint:audio: no game makes its own sound.");
