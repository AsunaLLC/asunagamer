import { describe, expect, it } from "vitest";
import { buildIndex, distance, isAnswer, normalize, resolve, suggest } from "./match";

const NAMES = ["Michael Jackson", "David Bowie", "Marie Curie", "Pierre Curie", "Brian May", "Theresa May", "Björk", "Prince", "Prince Philip", "Elvis Presley", "Elvis Costello", "Freddie Mercury"];
const index = buildIndex(NAMES, "Freddie Mercury", ["Freddie Mercury", "Farrokh Bulsara", "Larry Lurex"]);

describe("normalize", () => {
  it("folds case, accents, punctuation and spacing", () => {
    expect(normalize("  Björk ")).toBe("bjork");
    expect(normalize("Maria Skłodowska-Curie")).toBe("maria sklodowska curie");
    expect(normalize("Sinéad O’Connor")).toBe("sinead oconnor");
    expect(normalize("John F. Kennedy")).toBe("john f kennedy");
    expect(normalize("Simon & Garfunkel")).toBe("simon and garfunkel");
  });
});

describe("distance", () => {
  it("counts edits and transpositions", () => {
    expect(distance("bowie", "bowie", 2)).toBe(0);
    expect(distance("bwoie", "bowie", 2)).toBe(1);
    expect(distance("mercurey", "mercury", 2)).toBe(1);
    expect(distance("abc", "xyzxyz", 2)).toBe(3);
  });
});

describe("resolve", () => {
  const name = (n: string) => ({ kind: "name", name: n });

  it("matches full names and the answer's other names", () => {
    expect(resolve(index, "david bowie")).toEqual(name("David Bowie"));
    expect(resolve(index, "BJORK")).toEqual(name("Björk"));
    expect(resolve(index, "Farrokh Bulsara")).toEqual(name("Freddie Mercury"));
    expect(resolve(index, "Prince")).toEqual(name("Prince"));
  });

  it("matches a unique surname or first name", () => {
    expect(resolve(index, "Bowie")).toEqual(name("David Bowie"));
    expect(resolve(index, "mercury")).toEqual(name("Freddie Mercury"));
    expect(resolve(index, "Lurex")).toEqual(name("Freddie Mercury"));
  });

  it("asks which one when a word fits several people", () => {
    expect(resolve(index, "Curie")).toEqual({ kind: "ambiguous", options: ["Marie Curie", "Pierre Curie"] });
    expect(resolve(index, "elvis")).toEqual({ kind: "ambiguous", options: ["Elvis Presley", "Elvis Costello"] });
  });

  it("forgives small typos", () => {
    expect(resolve(index, "Fredie Mercurey")).toEqual(name("Freddie Mercury"));
    expect(resolve(index, "Micheal Jackson")).toEqual(name("Michael Jackson"));
    expect(resolve(index, "Bowi")).toEqual(name("David Bowie"));
  });

  it("does not guess at short or unknown names", () => {
    expect(resolve(index, "Mae")).toEqual({ kind: "unknown" });
    expect(resolve(index, "Ziggy Stardust")).toEqual({ kind: "unknown" });
    expect(resolve(index, "  ")).toEqual({ kind: "unknown" });
  });

  it("knows which names are the answer", () => {
    expect(isAnswer(index, "freddie mercury")).toBe(true);
    expect(isAnswer(index, "Larry Lurex")).toBe(true);
    expect(isAnswer(index, "David Bowie")).toBe(false);
  });
});

describe("suggest", () => {
  it("offers names starting with the query first, then word matches", () => {
    expect(suggest(index, "pri")).toEqual(["Prince", "Prince Philip"]);
    expect(suggest(index, "may")).toEqual(["Brian May", "Theresa May"]);
    expect(suggest(index, "el pre")).toEqual(["Elvis Presley"]);
  });

  it("waits for two letters and never reveals the answer's other names", () => {
    expect(suggest(index, "b")).toEqual([]);
    expect(suggest(index, "farrokh")).toEqual([]);
    expect(suggest(index, "larr")).toEqual([]);
  });

  it("caps the list", () => {
    expect(suggest(index, "pr", 1)).toEqual(["Prince"]);
  });
});
