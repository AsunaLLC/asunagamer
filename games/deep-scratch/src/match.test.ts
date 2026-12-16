import { describe, expect, it } from "vitest";
import { distance, keyOf, lookup, typoAllowance } from "./match";

describe("keyOf", () => {
  it("ignores case, accents, punctuation, 'the' and 'and'", () => {
    expect(keyOf("São Tomé and Príncipe")).toBe(keyOf("sao tome principe"));
    expect(keyOf("Côte d'Ivoire")).toBe("cotedivoire");
    expect(keyOf("The Bahamas")).toBe(keyOf("bahamas"));
    expect(keyOf("Trinidad & Tobago")).toBe(keyOf("Trinidad and Tobago"));
    expect(keyOf("Saint Vincent and the Grenadines")).toBe(keyOf("St. Vincent & Grenadines"));
    expect(keyOf("  TIMOR-LESTE ")).toBe("timorleste");
  });

  it("is empty for input with no letters", () => {
    expect(keyOf("  ?! ")).toBe("");
  });
});

describe("distance", () => {
  it("counts edits and adjacent swaps", () => {
    expect(distance("malawi", "malawi")).toBe(0);
    expect(distance("mozambiqe", "mozambique")).toBe(1);
    expect(distance("tnoga", "tonga")).toBe(1);
    expect(distance("austria", "australia")).toBe(2);
  });
});

describe("lookup", () => {
  const table = new Map([
    ["australia", "Australia"],
    ["austria", "Austria"],
    ["niger", "Niger"],
    ["nigeria", "Nigeria"],
    ["mali", "Mali"],
    ["malawi", "Malawi"],
    ["iran", "Iran"],
    ["iraq", "Iraq"],
  ]);

  it("prefers exact names over near ones", () => {
    expect(lookup(table, "Niger")).toEqual({ kind: "exact", ref: "Niger" });
    expect(lookup(table, "AUSTRIA")).toEqual({ kind: "exact", ref: "Austria" });
  });

  it("forgives small typos in longer names", () => {
    expect(lookup(table, "Australa")).toEqual({ kind: "fuzzy", ref: "Australia" });
    expect(lookup(table, "Malawe")).toEqual({ kind: "fuzzy", ref: "Malawi" });
  });

  it("never guesses for short names", () => {
    expect(typoAllowance(4)).toBe(0);
    expect(lookup(table, "Irak")).toEqual({ kind: "none" });
    expect(lookup(table, "Mal")).toEqual({ kind: "none" });
  });

  it("reports ties between different places", () => {
    const tied = new Map([
      ["gambia", "The Gambia"],
      ["zambia", "Zambia"],
    ]);
    expect(lookup(tied, "Bambia")).toEqual({ kind: "ambiguous", refs: ["The Gambia", "Zambia"] });
  });
});
