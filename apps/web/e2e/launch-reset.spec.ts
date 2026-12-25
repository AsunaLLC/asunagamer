import { PROGRESS_RESET_AT } from "@purrhaps/core";
import { ACCOUNTS_BUILD, expect, test } from "./fixtures";
import { FROZEN_NOW, TODAY } from "./queue";

// A browser that last visited before the launch reset: its old progress goes, its profile and settings stay.
test.use({ pastProgressReset: false });

const before = new Date(Date.parse(PROGRESS_RESET_AT) - 3_600_000).toISOString();
const oldResult = { puzzleNumber: 1, gameId: "common-thread", outcome: "won", tries: 3, maxTries: 5, shareBody: "", completedAt: before };

test("a tester's pre-launch progress is cleared once; profile and settings stay", async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.addInitScript((r) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("dg:v3:results", JSON.stringify({ "common-thread": r }));
    localStorage.setItem("dg:v3:state:common-thread", JSON.stringify({ guesses: ["x"] }));
    localStorage.setItem("dg:v2:playtest", "{}");
    localStorage.setItem("dg:v2:profile", JSON.stringify({ id: "0b5f3a2e-6a1c-4c2e-9a77-2f6f1d4b8c11", displayName: "River", avatar: "tuxedo" }));
    localStorage.setItem("dg:sound", JSON.stringify({ music: false, effects: false }));
  }, oldResult);
  await page.goto("/");
  expect(TODAY).toBe(1);
  await expect(page.locator("section.today .day-list li").first()).not.toContainText("Solved in 3/5");
  const kept = await page.evaluate(() => ({
    results: localStorage.getItem("dg:v3:results"),
    board: localStorage.getItem("dg:v3:state:common-thread"),
    playtest: localStorage.getItem("dg:v2:playtest"),
    profile: JSON.parse(localStorage.getItem("dg:v2:profile") ?? "null")?.displayName,
    sound: localStorage.getItem("dg:sound"),
    marker: localStorage.getItem("dg:progress-reset"),
  }));
  expect(kept.results === null || !kept.results.includes("Solved")).toBe(true);
  expect(kept.board).toBeNull();
  expect(kept.playtest).toBeNull();
  expect(kept.sound).not.toBeNull();
  expect(kept.marker).toBe(PROGRESS_RESET_AT);
  if (!ACCOUNTS_BUILD) expect(kept.profile).toBe("River");

  // Progress made after the reset survives the next visit.
  await page.evaluate(() => localStorage.setItem("dg:v3:state:time-warp", JSON.stringify({ order: [] })));
  await page.reload();
  expect(await page.evaluate(() => localStorage.getItem("dg:v3:state:time-warp"))).not.toBeNull();
});

test("a new guest starts with nothing to clear", async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.goto("/");
  await expect(page.locator("main")).toHaveAttribute("data-puzzle-number", "1");
  expect(await page.evaluate(() => localStorage.getItem("dg:progress-reset"))).toBe(PROGRESS_RESET_AT);
});

test("a signed-in tester's pre-launch results don't come back from the account", async ({ page }) => {
  test.skip(!ACCOUNTS_BUILD, "needs the accounts build");
  const uploads: unknown[] = [];
  await page.route("**/rest/v1/results*", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          json: [{ puzzle_id: "common-thread", puzzle_number: 1, game_id: "common-thread", outcome: "won", tries: 3,
            max_tries: 5, share_body: "", completed_at: before, slot: null, game_title: null, score_label: null, score: null, perfect: null }],
        })
      : route.fulfill({ json: [] }),
  );
  await page.route("**/rest/v1/rpc/merge_results*", (route) => {
    uploads.push(route.request().postDataJSON());
    return route.fulfill({ json: null });
  });
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.goto("/");
  await expect(page.locator("main")).toHaveAttribute("data-puzzle-number", "1");
  await page.waitForTimeout(1500);
  await expect(page.locator("section.today .day-list li").first()).not.toContainText("Solved in 3/5");
  expect(await page.evaluate(() => localStorage.getItem("dg:v3:results") ?? "")).not.toContain("common-thread");
  expect(JSON.stringify(uploads)).not.toContain(before);
});
