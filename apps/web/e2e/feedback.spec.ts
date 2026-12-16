import { expect, test } from "@playwright/test";
import { catalog, FROZEN_NOW } from "./queue";

const EMOJI = /\p{Extended_Pictographic}/u;

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW);
});

test("playtest feedback: rate on a 320×560 phone, keep it on the device, send a prefilled GitHub issue", async ({
  page,
  context,
  request,
}) => {
  const n = (await catalog(request)).days[0]!.puzzleNumber;
  // Today's first puzzle; the other two keep their own feedback.
  const manifest = (await (await request.get(`/cdn/daily/${n}/manifest.json`)).json()).puzzles[0];
  await context.route("https://github.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<title>GitHub stub</title>" }),
  );
  await page.setViewportSize({ width: 320, height: 560 });

  // Unfinished puzzles have no panel, even in the Statistics dialog.
  await page.goto(`/play/?n=${n}&p=1`);
  await page.getByRole("button", { name: "Statistics" }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Statistics" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Playtest feedback" })).toHaveCount(0);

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
            scoreLabel: "Within 4% · Great",
            score: 85,
            perfect: false,
            completedAt: "2026-12-16T18:00:00Z",
          },
        }),
      ),
    [n, manifest.game.id] as const,
  );
  await page.reload();

  const dialog = page.getByRole("dialog");
  const panel = dialog.getByRole("region", { name: "Playtest feedback" });
  await expect(panel.getByRole("heading", { name: `Rate ${manifest.title}` })).toBeVisible();
  await expect(panel).toContainText("Playtest feedback");
  await expect(panel.getByRole("button", { name: "Send on GitHub" })).toBeDisabled();

  // Every option is a 44px touch target, nothing overflows, and no emoji anywhere.
  for (const chip of await panel.locator(".feedback-chip span").all()) {
    const box = await chip.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  expect(await dialog.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(false);
  expect(await panel.innerText()).not.toMatch(EMOJI);

  const answer = (group: string, option: string) =>
    panel.getByRole("radiogroup", { name: group }).getByRole("radio", { name: option, exact: true }).check();
  await answer("How fun was it?", "4 out of 5, Fun");
  await answer("Would you play this again tomorrow?", "Yes");
  await answer("Difficulty", "Too hard");
  await expect(panel.getByRole("button", { name: "Send on GitHub" })).toBeDisabled();
  await answer("Were the rules clear?", "No");
  await answer("Verdict", "Fix");
  await panel.getByRole("textbox", { name: "Note (optional)" }).fill("Fun, but the prices felt random.");

  // Answers stay on the device.
  await page.reload();
  await expect(panel.getByRole("radio", { name: "4 out of 5, Fun" })).toBeChecked();
  await expect(panel.getByRole("radiogroup", { name: "Verdict" }).getByRole("radio", { name: "Fix" })).toBeChecked();
  await expect(panel.getByRole("textbox", { name: "Note (optional)" })).toHaveValue("Fun, but the prices felt random.");

  const send = panel.getByRole("link", { name: "Send on GitHub" });
  await expect(send).toHaveAttribute("target", "_blank");
  const href = new URL((await send.getAttribute("href"))!);
  expect(`${href.origin}${href.pathname}`).toBe("https://github.com/AsunaLLC/asunagamer/issues/new");
  expect(Object.fromEntries(href.searchParams)).toMatchObject({
    template: "game-feedback.yml",
    title: `[feedback] ${manifest.game.id} #${n}: Fix, fun 4/5`,
    verdict: "Fix",
    fun: "4/5",
    again: "Yes",
    difficulty: "Too hard",
    rules: "No",
    note: "Fun, but the prices felt random.",
    game: manifest.game.id,
    game_title: manifest.title,
    version: manifest.game.version,
    puzzle: String(n),
    outcome: "Won",
    result: "Within 4% · Great",
    score: "85",
  });
  expect(href.searchParams.has("labels")).toBe(false);

  const [popup] = await Promise.all([page.waitForEvent("popup"), send.click()]);
  expect(popup.url()).toBe(href.toString());
  await popup.close();
  await expect(panel.getByRole("status")).toContainText("Opened on GitHub");
  await expect(panel.getByRole("link", { name: "Send again on GitHub" })).toBeVisible();

  await page.clock.setFixedTime(new Date(FROZEN_NOW.getTime() + 60_000));
  await answer("Verdict", "Keep");
  await expect(panel.getByRole("status")).toContainText("Changed since you opened it on GitHub");
  expect(await panel.innerText()).not.toMatch(EMOJI);
});
