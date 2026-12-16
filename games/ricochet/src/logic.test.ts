import { expect, it } from "vitest";
import { bounce, initial } from "./logic";

it("banks through multiple targets and counts repeated passes only once", () => {
  const ball = initial();
  bounce(ball, { angle: -67 * Math.PI / 180, power: 100 });
  expect(ball.hits.size).toBe(11);
  const vertical = initial();
  bounce(vertical, { angle: -Math.PI / 2, power: 100 });
  expect(vertical.hits.size).toBe(2);
});
