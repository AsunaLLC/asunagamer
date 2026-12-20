import { expect, test } from "./fixtures";
import { catalog, FROZEN_NOW } from "./queue";
import { results } from "./results";
import { isStagingBuild } from "./site";
import { spinOnly } from "./spin";

const EMOJI = /\p{Extended_Pictographic}/u;

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

test("playtest feedback stays out of the way, then sends what's wrong as a prefilled GitHub issue on a 320×560 phone", async ({
  page,
  context,
  request,
}) => {
  test.skip(!(await isStagingBuild(request)), "Playtest feedback is staging-only (FEEDBACK_ENABLED)");
  const n = (await catalog(request)).days[0]!.puzzleNumber;
  // Today's first puzzle; the other two keep their own feedback.
  const manifest = (await (await request.get(`/cdn/daily/${n}/manifest.json`)).json()).puzzles[0];
  await context.route("https://github.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<title>GitHub stub</title>" }),
  );
  await page.setViewportSize({ width: 320, height: 560 });

  // Unfinished puzzles have no feedback control, even in the Statistics dialog.
  await page.goto(`/play/?n=${n}&p=1`);
  await page.getByRole("button", { name: "Statistics" }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Statistics" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Something off? Tell us" })).toHaveCount(0);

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
            completedAt: "2026-12-16T18:00:00Z",
          },
        }),
      ),
    [n, manifest.game.id] as const,
  );
  await page.reload();

  // By default there is no form: every game is a keep unless someone says otherwise.
  const sheet = results(page);
  const toggle = sheet.getByRole("button", { name: "Something off? Tell us" });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(sheet.getByRole("region", { name: "Playtest feedback" })).toHaveCount(0);
  await expect(sheet.getByRole("radio")).toHaveCount(0);
  await expect(sheet).not.toContainText("How fun");
  expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const panel = sheet.getByRole("region", { name: "Playtest feedback" });
  await expect(panel.getByRole("heading", { name: `What's off with ${manifest.title}?` })).toBeVisible();
  await expect(panel.getByRole("radio", { name: /keep/i })).toHaveCount(0);
  const verdict = panel.getByRole("radiogroup", { name: "What should happen?" });
  await expect(verdict.getByRole("radio", { name: "Fix it" })).toBeChecked();
  await expect(panel.getByRole("button", { name: "Send on GitHub" })).toBeDisabled();

  // Every option is a 44px touch target, nothing overflows, and no emoji anywhere.
  for (const chip of await panel.locator(".feedback-chip span").all()) {
    const box = await chip.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  expect(await sheet.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(false);
  expect(await panel.innerText()).not.toMatch(EMOJI);

  const problems = panel.getByRole("group", { name: "What's wrong?" });
  await problems.getByRole("checkbox", { name: "Too long" }).check();
  await expect(panel.getByRole("link", { name: "Send on GitHub" })).toBeVisible();
  await problems.getByRole("checkbox", { name: "Not fun" }).check();
  await problems.getByRole("checkbox", { name: "Bugs or controls" }).check();
  await problems.getByRole("checkbox", { name: "Bugs or controls" }).uncheck();
  await verdict.getByRole("radio", { name: "Cut the game" }).check();
  await panel.getByRole("textbox", { name: "Note (optional)" }).fill("Dragged on after the third round.");

  // Answers stay on the device; the control stays collapsed and notes the draft.
  await page.reload();
  await expect(sheet.getByRole("region", { name: "Playtest feedback" })).toHaveCount(0);
  await expect(sheet).toContainText("Draft saved on this device");
  await toggle.click();
  await expect(problems.getByRole("checkbox", { name: "Too long" })).toBeChecked();
  await expect(problems.getByRole("checkbox", { name: "Bugs or controls" })).not.toBeChecked();
  await expect(verdict.getByRole("radio", { name: "Cut the game" })).toBeChecked();
  await expect(panel.getByRole("textbox", { name: "Note (optional)" })).toHaveValue("Dragged on after the third round.");

  const send = panel.getByRole("link", { name: "Send on GitHub" });
  await expect(send).toHaveAttribute("target", "_blank");
  const href = new URL((await send.getAttribute("href"))!);
  expect(`${href.origin}${href.pathname}`).toBe("https://github.com/AsunaLLC/asunagamer/issues/new");
  expect(Object.fromEntries(href.searchParams)).toMatchObject({
    template: "game-feedback.yml",
    title: `[feedback] ${manifest.game.id} #${n}: Cut: Not fun, Too long`,
    problems: "Not fun, Too long",
    verdict: "Cut",
    note: "Dragged on after the third round.",
    game: manifest.game.id,
    game_title: manifest.title,
    version: manifest.game.version,
    puzzle: String(n),
    outcome: "Won",
    result: "24/28 points",
    score: "86",
  });
  expect(href.searchParams.has("labels")).toBe(false);
  expect(href.searchParams.has("fun")).toBe(false);

  const [popup] = await Promise.all([page.waitForEvent("popup"), send.click()]);
  expect(popup.url()).toBe(href.toString());
  await popup.close();
  await expect(panel.getByRole("status")).toContainText("Opened on GitHub");
  await expect(panel.getByRole("link", { name: "Send again on GitHub" })).toBeVisible();

  await page.clock.setFixedTime(new Date(FROZEN_NOW.getTime() + 60_000));
  await problems.getByRole("checkbox", { name: "Too hard" }).check();
  await expect(panel.getByRole("status")).toContainText("Changed since you opened it on GitHub");
  expect(await panel.innerText()).not.toMatch(EMOJI);

  await toggle.click();
  await expect(sheet.getByRole("region", { name: "Playtest feedback" })).toHaveCount(0);
  await expect(sheet).toContainText("Opened on GitHub");
});

test("playtest feedback shows on staging builds only: production has no control, panel or gap, daily or spin", async ({
  page,
  request,
}) => {
  const staging = await isStagingBuild(request);
  const n = (await catalog(request)).days[0]!.puzzleNumber;
  const manifest = (await (await request.get(`/cdn/daily/${n}/manifest.json`)).json()).puzzles[0];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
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
            completedAt: "2026-12-16T18:00:00Z",
          },
        }),
      ),
    [n, manifest.game.id] as const,
  );

  const expectFeedback = async (where: string) => {
    const sheet = results(page);
    await expect(sheet.getByTestId("stat-played").or(sheet.locator(".spin-done")).first(), where).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Something off? Tell us" }), where).toHaveCount(staging ? 1 : 0);
    await expect(page.locator(".feedback"), where).toHaveCount(staging ? 1 : 0);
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
  await game.getByText("Lock in order").click();
  await expectFeedback("spin results");
});
