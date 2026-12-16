import { expect, it } from "vitest";
import { putt, tee } from "./logic";

it("blocks a straight putt but permits a banked hole in one", () => {
  const straight = tee();
  putt(straight, { angle: -Math.PI / 2, power: 66 });
  expect(straight.sunk).toBe(false);
  const bank = tee();
  let reachedRail = false;
  putt(bank, { angle: -72 * Math.PI / 180, power: 66 }, (b) => {
    if (b.x >= 284 || b.x <= 16) reachedRail = true;
  });
  expect(reachedRail).toBe(true);
  expect(bank.sunk).toBe(true);
});
