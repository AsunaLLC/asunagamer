import { expect, it } from "vitest";
import { accuracy, parsePrice, score } from "./logic";

it("scores relative errors symmetrically and floors each item before averaging", () => {
  expect(accuracy(75, 100)).toBe(accuracy(125, 100));
  expect(score([100, 250, 100], [100, 100, 150])).toBe("55.6");
  expect(score([62, 410], [62, 410])).toBe("100.0");
});

it("accepts decimal keypad input without silently rounding bad estimates", () => {
  expect(parsePrice(",95")).toBe(95);
  expect(parsePrice("1.2")).toBe(120);
  for (const s of ["", "0", "3.999", "-2", "1e2"]) expect(parsePrice(s)).toBeNull();
});
