import { publicShareBody } from "../src/lib/share";
import { expect, test } from "./fixtures";
import { finished, FROZEN_NOW, manifest, seedResults, TODAY } from "./queue";
import { sharedText } from "./share";

test("a new game's text card needs no host registration", () => {
  const card = "Mewtex's patent office: 4 of 5 approved!\n\nTwo whiskers left. 猫の勝ち";
  expect(publicShareBody(card)).toBe(card);
  expect(publicShareBody("a".repeat(600))).toHaveLength(600);
  expect(publicShareBody("Mew\u0000tex\r\n\u202e9 lives\u007f")).toBe("Mewtex\n9 lives");
});

test("share text preserves existing game cards", () => {
  for (const text of [
    "🟪🟧⬛\n🟪🟪🟪", "3 shots · Perfect!", "1 of 3 pocketed", "11/28 pairs in order", "94.5% accuracy",
    "Hole in one!", "Missed in 6", "2 strokes", "2/12 paws", "3 links", "No connection", "2/3 correct\n🟪⬛🟪",
    "⚖️ 1 weighing\n🟪🟪🟪🟪🟪", "🔬 2 tests\n⬛🟪🟪", "⬛⬇️\n🟧⬆️\n🟪",
  ]) {
    expect(publicShareBody(text)).toBe(text);
  }
});

test("reject blank, oversized and link-bearing cards explicitly", () => {
  for (const text of [
    " \n\u0000", "x".repeat(601), "11/28 pairs in order\nhttps://invalid.example/",
    "Visit www.example.org", "Try example.com/play", "//example.org", "h\u200bttps://host",
    "http:\u0000//host", "mailto:cat@example.org", "https：／／host",
  ]) {
    expect(publicShareBody(text)).toBeNull();
  }
});

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("custom cards reach the share sheet; rejected cards visibly fall back to the score", async ({ page, request }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  const { puzzles } = await manifest(request, TODAY);
  await page.goto("/");
  async function loadCard(body: string) {
    await seedResults(page, puzzles.map((p, i) => finished(TODAY, p.slot, p.game.id, {
      puzzleId: p.puzzleId, shareBody: i === 0 ? body : "🐾",
    })));
  }
  const card = "Patents granted: 4/5.\n\nThe cat kept the blueprints!";
  await loadCard(card);
  expect(await sharedText(page)).toContain(`1. ${puzzles[0]!.title} · Solved in 2/6\n${card}\n\n2. `);

  await loadCard("Do not forward https://example.org/");
  await expect(page.getByText(/full card is unavailable/)).toBeVisible();
  const text = await sharedText(page);
  expect(text).toContain(`1. ${puzzles[0]!.title} · Solved in 2/6\n\n2. `);
  expect(text?.split("\n").at(-1)).toBe(new URL("/", page.url()).href);
  expect(text).not.toContain("example.org");
});

test("old links open the ordinary home page without accessing the old local book", async ({ page, request }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  const first = (await manifest(request, TODAY)).puzzles[0]!;
  const player = { id: "94433a6f-5593-4ea0-91b4-d047ced96080", displayName: "River", avatar: "ginger" };
  const score = { puzzleNumber: TODAY, gameId: first.game.id, outcome: "won", tries: 1, maxTries: first.maxTries };
  const group = { id: "1c42f2fa-5b19-4f79-af31-6859e7bda52c", name: "Cat club" };
  const profile = { id: "06250000-0000-4000-8000-000000000009", displayName: "Velvet Beans", avatar: "black" };
  const key = `dg:v2:social:${profile.id}`;
  await page.addInitScript(({ profile, key }) => {
    localStorage.setItem("dg:v2:profile", JSON.stringify(profile));
    localStorage.setItem(key, "untouched");
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (name) {
      if (name === key) document.documentElement.dataset.bookRead = "true";
      return read.call(this, name);
    };
  }, { profile, key });
  for (const [name, payload] of Object.entries({ challenge: { score }, invite: { group } })) {
    const hash = Buffer.from(JSON.stringify({ v: 1, player, ...payload })).toString("base64url");
    await page.goto(`/#${name}=${hash}`);
    await expect(page.getByRole("link", { name: "Play", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Open Profile$/ }).locator("bdi")).toHaveText(profile.displayName);
    await expect(page.getByRole("region", { name: "Social play" })).toHaveCount(0);
    expect(await page.evaluate((key) => localStorage[key], key)).toBe("untouched");
    await expect(page.locator("html")).not.toHaveAttribute("data-book-read", "true");
  }
});
