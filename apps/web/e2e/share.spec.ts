import { xWeightedLength, X_POST_LIMIT } from "@purrhaps/core";
import { shareLine } from "../src/lib/share";
import { expect, test } from "./fixtures";
import { finished, FROZEN_NOW, manifest, seedResults, TODAY } from "./queue";
import { sharedText } from "./share";

test("a title or result line shares as one clean line", () => {
  expect(shareLine("21/24 placements")).toBe("21/24 placements");
  expect(shareLine("Mew\u0000tex\r\n\u202e9 lives\u007f  猫の勝ち")).toBe("Mew tex 9 lives 猫の勝ち");
});

test("blank and link-bearing lines are never shared", () => {
  for (const text of [
    " \n\u0000", "3/5 www.example.org", "Try example.com/play", "//example.org", "h\u200bttps://host",
    "http:\u0000//host", "mailto:cat@example.org", "https：／／host", "https://invalid.example/",
  ]) {
    expect(shareLine(text)).toBeNull();
  }
});

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("the day shares as one short post: games' own cards stay out, and a result line with a link says the score", async ({ page, request }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  const { puzzles } = await manifest(request, TODAY);
  await page.goto("/");
  const card = "Patents granted: 4/5.\n\nThe cat kept the blueprints!";
  await seedResults(page, puzzles.map((p, i) => finished(TODAY, p.slot, p.game.id, {
    puzzleId: p.puzzleId,
    shareBody: card,
    ...(i === 1 ? { score: 70, scoreLabel: "7/10 at www.example.org" } : {}),
  })));
  await expect(page.locator(".today-share .share-note")).toHaveText("Share your scores without revealing the answers.");
  const text = (await sharedText(page))!;
  expect(text).not.toContain("Patents");
  expect(text).not.toContain("example.org");
  expect(text).toContain(`${puzzles[1]!.title} · Score 70\n`);
  expect(text.split("\n").at(-1)).toBe(new URL("/", page.url()).href);
  expect(xWeightedLength(text)).toBeLessThanOrEqual(X_POST_LIMIT);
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
