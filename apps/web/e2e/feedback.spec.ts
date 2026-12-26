import type { Page, Route } from "@playwright/test";
import { ACCOUNTS_BUILD, expect, test } from "./fixtures";
import { catalog, FROZEN_NOW } from "./queue";
import { results } from "./results";
import { isStagingBuild } from "./site";
import { spinOnly } from "./spin";

const EMOJI = /\p{Extended_Pictographic}/u;

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

/** A finished first puzzle of the newest day, so its results sheet opens on load. */
async function seedFinished(page: Page, n: number, gameId: string) {
  await page.evaluate(
    ([n, gameId]) =>
      localStorage.setItem(
        "dg:v2:results",
        JSON.stringify({
          [n]: {
            puzzleNumber: n,
            gameId,
            outcome: "won",
            tries: 1,
            maxTries: 1,
            shareBody: "x",
            scoreLabel: "24/28 points",
            score: 86,
            perfect: false,
            completedAt: "2026-12-25T01:00:00Z",
          },
        }),
      ),
    [n, gameId] as const,
  );
}

/** The rows the page tried to insert into the feedback table; `reply` decides each answer. */
async function stubFeedbackTable(page: Page, reply: () => "ok" | "fail") {
  const sent: { row: Record<string, unknown>; prefer: string; apikey: string }[] = [];
  await page.context().route("**/rest/v1/feedback*", async (route: Route) => {
    const req = route.request();
    if (req.method() !== "POST") return route.fulfill({ status: 405, json: {} });
    const body = req.postDataJSON() as Record<string, unknown> | Record<string, unknown>[];
    sent.push({ row: Array.isArray(body) ? body[0]! : body, prefer: (await req.allHeaders()).prefer ?? "", apikey: (await req.allHeaders()).apikey ?? "" });
    if (reply() === "fail") {
      return route.fulfill({ status: 404, json: { code: "PGRST205", message: "Could not find the table 'public.feedback' in the schema cache" } });
    }
    return route.fulfill({ status: 201, body: "" });
  });
  return sent;
}

test("playtest feedback stays out of the way, then sends what's wrong to the feedback table once, on a 320×560 phone", async ({
  page,
  request,
}) => {
  test.skip(!ACCOUNTS_BUILD, "Playtest feedback needs Supabase (FEEDBACK_ENABLED)");
  const build = (await isStagingBuild(request)) ? "staging" : "production";
  const n = (await catalog(request)).days[0]!.puzzleNumber;
  // Today's first puzzle; the other two keep their own feedback.
  const manifest = (await (await request.get(`/cdn/daily/${n}/manifest.json`)).json()).puzzles[0];
  let answer: "ok" | "fail" = "fail";
  const sent = await stubFeedbackTable(page, () => answer);
  await page.setViewportSize({ width: 320, height: 560 });

  // Unfinished puzzles have no feedback control, even in the Statistics dialog.
  await page.goto(`/play/?n=${n}&p=1`);
  await page.getByRole("button", { name: "Statistics" }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Statistics" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Something off? Tell us" })).toHaveCount(0);

  await seedFinished(page, n, manifest.game.id);
  await page.reload();

  // By default there is no form: every game is a keep unless someone says otherwise.
  const sheet = results(page);
  const toggle = sheet.getByRole("button", { name: "Something off? Tell us" });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(sheet.getByRole("region", { name: "Playtest feedback" })).toHaveCount(0);
  await expect(sheet.getByRole("radio")).toHaveCount(0);
  expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const panel = sheet.getByRole("region", { name: "Playtest feedback" });
  await expect(panel.getByRole("heading", { name: `What's off with ${manifest.title}?` })).toBeVisible();
  const verdict = panel.getByRole("radiogroup", { name: "What should happen?" });
  await expect(verdict.getByRole("radio", { name: "Fix it" })).toBeChecked();
  const send = panel.getByRole("button", { name: "Send", exact: true });
  await expect(send).toBeDisabled();
  await expect(panel.getByRole("status")).toHaveText("Pick what's wrong or add a note to send it.");

  // Every option is a 44px touch target, nothing overflows, and no emoji anywhere.
  for (const chip of await panel.locator(".feedback-chip span").all()) {
    const box = await chip.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  expect(await sheet.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(false);

  const problems = panel.getByRole("group", { name: "What's wrong?" });
  await problems.getByRole("checkbox", { name: "Too long" }).check();
  await problems.getByRole("checkbox", { name: "Not fun" }).check();
  await problems.getByRole("checkbox", { name: "Bugs or controls" }).check();
  await problems.getByRole("checkbox", { name: "Bugs or controls" }).uncheck();
  await verdict.getByRole("radio", { name: "Cut the game" }).check();
  const note = panel.getByRole("textbox", { name: "Note (optional)" });
  await note.fill("  Dragged on after the third round.  ");
  await expect(note).toHaveAttribute("maxlength", "500");
  await expect(panel.getByRole("status")).toHaveText("Saved on this device. Send shares it with our team only.");

  // Answers stay on the device until sent; the control stays collapsed and notes the draft.
  await page.reload();
  await expect(sheet.getByRole("region", { name: "Playtest feedback" })).toHaveCount(0);
  await expect(sheet).toContainText("Draft saved on this device");
  await toggle.click();
  await expect(problems.getByRole("checkbox", { name: "Too long" })).toBeChecked();
  await expect(verdict.getByRole("radio", { name: "Cut the game" })).toBeChecked();
  expect(sent).toHaveLength(0);

  // The table can't take it (here: not there yet). The panel says so, keeps the answers and lets them retry.
  const before = await panel.boundingBox();
  await send.click();
  await expect(panel.getByRole("status")).toHaveText("Couldn't send it. Your answers are kept; try again soon.");
  await expect(send).toBeEnabled();
  await expect(problems.getByRole("checkbox", { name: "Too long" })).toBeEnabled();
  await expect(note).toHaveValue("  Dragged on after the third round.  ");
  expect((await panel.boundingBox())!.height).toBeCloseTo(before!.height, 0);
  expect(sent).toHaveLength(1);

  // Sent: exactly the table's columns, nothing about the device, and no row asked back.
  answer = "ok";
  await send.click();
  await expect(panel.getByRole("status")).toContainText("Thanks, we read every one.");
  expect(sent).toHaveLength(2);
  expect(sent[1]!.row).toEqual({
    build,
    game_id: manifest.game.id,
    game_version: manifest.game.version,
    puzzle_id: manifest.puzzleId,
    problems: ["not-fun", "too-long"],
    verdict: "cut",
    comment: "Dragged on after the third round.",
  });
  expect(sent[1]!.prefer).not.toContain("return=representation");
  expect(sent[1]!.apikey).not.toBe("");

  // One per puzzle per device: the answers are final, and nothing sends twice.
  await expect(panel.getByRole("button", { name: "Sent", exact: true })).toBeDisabled();
  await expect(problems.getByRole("checkbox", { name: "Too hard" })).toBeDisabled();
  await expect(verdict.getByRole("radio", { name: "Fix it" })).toBeDisabled();
  await expect(note).toHaveAttribute("readonly", "");
  expect((await panel.boundingBox())!.height).toBeCloseTo(before!.height, 0);
  expect(await panel.innerText()).not.toMatch(EMOJI);

  await page.reload();
  await expect(sheet).toContainText("Sent Dec");
  await toggle.click();
  await expect(panel.getByRole("button", { name: "Sent", exact: true })).toBeDisabled();
  await expect(problems.getByRole("checkbox", { name: "Too long" })).toBeChecked();
  expect(sent).toHaveLength(2);
});

test("playtest feedback shows wherever Supabase is configured, staging or production; without it, no control, panel or gap", async ({
  page,
  request,
}) => {
  const enabled = ACCOUNTS_BUILD;
  const n = (await catalog(request)).days[0]!.puzzleNumber;
  const manifest = (await (await request.get(`/cdn/daily/${n}/manifest.json`)).json()).puzzles[0];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await seedFinished(page, n, manifest.game.id);

  const expectFeedback = async (where: string) => {
    const sheet = results(page);
    await expect(sheet.getByTestId("stat-played").or(sheet.locator(".spin-done")).first(), where).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Something off? Tell us" }), where).toHaveCount(enabled ? 1 : 0);
    await expect(page.locator(".feedback"), where).toHaveCount(enabled ? 1 : 0);
    // Whatever closes the sheet's body sits on its padding, not above an empty slot.
    const gap = await sheet.locator(".results-body").evaluate((body) => {
      const last = body.lastElementChild!.getBoundingClientRect();
      const box = body.getBoundingClientRect();
      return box.bottom - parseFloat(getComputedStyle(body).paddingBottom) - last.bottom;
    });
    expect(Math.abs(gap), where).toBeLessThanOrEqual(1);
  };

  await page.goto(`/play/?n=${n}&p=1`);
  await expectFeedback("daily results");

  await spinOnly(page, request, "time-warp");
  await page.goto("/spin/?game=time-warp&level=l2");
  const game = page.frameLocator('iframe[title="Random game"]');
  await game.getByRole("button", { name: "Start" }).click();
  // Time Warp takes two submissions; the dealt order is never right.
  await game.getByText("Submit order").click();
  await game.getByText("Submit order").click();
  await expectFeedback("spin results");
});
