/**
 * Prints rooms that pass every check, with how the bots do on each, for
 * writing new puzzles: `pnpm --filter @purrhaps/game-nap-spotter rooms [count] [seed]`.
 */
import { BOTS, play } from "./bots";
import { generate } from "./generate";
import { boardOf } from "./logic";

const [count = "5", seed = String(Date.now() % 100000)] = process.argv.slice(2);
for (const p of generate(Number(count), Number(seed))) {
  const rate = (name: string) => {
    let won = 0;
    for (let s = 1; s <= 40; s++) if (play(p, BOTS[name]!, s).outcome === "won") won++;
    return Math.round((won / 40) * 100);
  };
  console.log(`par ${boardOf(p).par} · typical ${rate("typical")}% · careful ${rate("careful")}% · naive ${rate("naive")}%`);
  console.log(JSON.stringify(p));
}
