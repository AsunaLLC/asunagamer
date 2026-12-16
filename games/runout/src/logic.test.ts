import { expect, it } from "vitest";
import { pockets, rack, shoot, target } from "./logic";

it("allows a three-shot run across every mirrored layout and offset", () => {
  for (let n = 1; n <= 20; n++) {
    const balls = rack(n);
    const cue = balls[0]!;
    for (const [i, power] of [60, 65, 65].entries()) {
      const b = target(balls)!;
      const p = pockets.find((p) => p.x === ((i === 1) !== Boolean(n % 2) ? 300 : 0)
        && p.y === (n % 4 >= 2 ? 480 - i * 240 : i * 240))!;
      const normal = Math.atan2(b.y - p.y, b.x - p.x);
      const angle = Math.atan2(b.y + 20 * Math.sin(normal) - cue.y, b.x + 20 * Math.cos(normal) - cue.x);
      shoot(balls, { angle, power });
      expect(b.sunk).toBe(true);
    }
    expect(target(balls)).toBeUndefined();
  }
});

it("re-spots a scratch and does not credit a premature 8", () => {
  const balls = rack(16);
  const cue = balls[0]!;
  Object.assign(cue, { x: 50, y: 240 });
  expect(shoot(balls, { angle: Math.PI, power: 40 })).toMatch(/Scratch/);
  expect(cue.sunk).toBe(false);
  Object.assign(cue, { x: 200, y: 240 });
  Object.assign(balls[2]!, { x: 250, y: 240 });
  expect(shoot(balls, { angle: 0, power: 40 })).toMatch(/7 first/);
  expect(balls[2]!.sunk).toBe(false);
});
