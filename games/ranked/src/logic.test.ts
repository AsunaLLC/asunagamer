import { expect, it } from "vitest";
import { pairs } from "@purrhaps/play/pairs";
import { diameters } from "./logic";

it("gives full credit for decreasing diameter, not distance from the Sun", () => {
  const { entries } = diameters();
  const order = ["Jupiter", "Saturn", "Uranus", "Neptune", "Earth", "Venus", "Mars", "Mercury"];
  expect(pairs(order.map((name) => entries.findIndex((e) => e.label === name)))).toBe(28);
});
