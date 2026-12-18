import { describe, expect, it } from "vitest";
import formYaml from "../../../.github/ISSUE_TEMPLATE/game-feedback.yml?raw";
import {
  type FeedbackAnswers,
  FEEDBACK_FIELDS,
  FEEDBACK_LABEL,
  FEEDBACK_NOTE_MAX,
  FEEDBACK_NOTE_URL_BUDGET,
  type FeedbackContext,
  feedbackIssueUrl,
  FeedbackStore,
  fitFeedbackNote,
  hasFeedback,
  type SavedFeedback,
} from "./feedback";
import { type FeedbackIssue, parseFeedbackIssueBody, parseProblems, summarizeFeedback } from "./feedback-report";
import { MemoryStore } from "./results";

const answers: FeedbackAnswers = {
  problems: ["too-long", "not-fun", "too-long"],
  verdict: "cut",
  note: "  Dragged on after the third round.  ",
};

const context: FeedbackContext = {
  gameId: "time-warp",
  gameTitle: "Time Warp",
  gameVersion: "0.2.2",
  puzzleNumber: 1,
  outcome: "won",
  resultLabel: "24/28 pairs",
  score: 86,
  siteCommit: "abc123",
};

/** Render prefill params the way GitHub renders the submitted issue form. */
function bodyFromUrl(url: string): string {
  const params = new URL(url).searchParams;
  return Object.values(FEEDBACK_FIELDS)
    .map(({ id, label }) => `### ${label}\n\n${params.get(id) ?? "_No response_"}`)
    .join("\n\n");
}

describe("feedbackIssueUrl", () => {
  it("prefills the feedback form without passing labels", () => {
    const url = new URL(feedbackIssueUrl("AsunaLLC/asunagamer", answers, context));
    expect(`${url.origin}${url.pathname}`).toBe("https://github.com/AsunaLLC/asunagamer/issues/new");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      template: "game-feedback.yml",
      title: "[feedback] time-warp #1: Cut: Not fun, Too long",
      problems: "Not fun, Too long",
      verdict: "Cut",
      note: "Dragged on after the third round.",
      game: "time-warp",
      game_title: "Time Warp",
      version: "0.2.2",
      puzzle: "1",
      outcome: "Won",
      result: "24/28 pairs",
      score: "86",
      commit: "abc123",
    });
  });

  it("defaults to Fix, omits empty fields and rejects odd repositories", () => {
    const url = new URL(feedbackIssueUrl("o/r", { note: "Hmm" }, { ...context, siteCommit: "" }));
    expect(url.searchParams.get("verdict")).toBe("Fix");
    expect(url.searchParams.get("title")).toBe("[feedback] time-warp #1: Fix");
    expect(url.searchParams.has("problems")).toBe(false);
    expect(url.searchParams.has("commit")).toBe(false);
    expect(() => feedbackIssueUrl("not a repo", answers, context)).toThrow();
    expect(() => feedbackIssueUrl("o/r/../x", answers, context)).toThrow();
  });
});

describe("random spin feedback", () => {
  const spin: FeedbackContext = { ...context, puzzleNumber: undefined, level: "time-warp/l2" };

  it("names the level and the spin instead of a day, and parses back to the same game", () => {
    const url = feedbackIssueUrl("o/r", answers, spin);
    const params = new URL(url).searchParams;
    expect(params.get("title")).toBe("[feedback] time-warp spin l2: Cut: Not fun, Too long");
    expect(params.get("level")).toBe("time-warp/l2");
    expect(params.has("puzzle")).toBe(false);
    expect(parseFeedbackIssueBody(bodyFromUrl(url))).toMatchObject({ gameId: "time-warp", level: "time-warp/l2" });
    expect(parseFeedbackIssueBody(bodyFromUrl(url))?.puzzleNumber).toBeUndefined();
  });

  it("keeps level feedback apart from daily feedback, and only for the level's own game", () => {
    const store = new FeedbackStore(new MemoryStore());
    const daily = { puzzleNumber: 2, gameId: "time-warp", gameVersion: "1", updatedAt: "t", note: "daily" };
    const level = { level: "time-warp/l2", gameId: "time-warp", gameVersion: "1", updatedAt: "t", note: "spin" };
    store.save(daily);
    store.save(level);
    expect(store.get(2)?.note).toBe("daily");
    expect(store.getLevel("time-warp/l2")?.note).toBe("spin");
    expect(store.getLevel("time-warp/l1")).toBeNull();
    expect(() => store.save({ ...level, gameId: "fat-cat" })).toThrow();
    expect(() => store.save({ ...level, puzzleNumber: 2 })).toThrow();
  });
});

describe("fitFeedbackNote", () => {
  it("keeps long non-ASCII notes inside GitHub's URL limit without splitting characters", () => {
    const cjk = "猫".repeat(FEEDBACK_NOTE_MAX);
    const url = feedbackIssueUrl("AsunaLLC/asunagamer", { ...answers, note: cjk }, context);
    expect(url.length).toBeLessThan(6000);
    expect(new URL(url).searchParams.get("note")).toBe("猫".repeat(FEEDBACK_NOTE_URL_BUDGET / 9));
    expect(fitFeedbackNote("\u{1F43E}".repeat(FEEDBACK_NOTE_MAX))).toBe("\u{1F43E}".repeat(FEEDBACK_NOTE_URL_BUDGET / 12));
    expect(fitFeedbackNote("x".repeat(FEEDBACK_NOTE_MAX + 5))).toHaveLength(FEEDBACK_NOTE_MAX);
  });
});

describe("hasFeedback", () => {
  it("needs a problem or a note", () => {
    expect(hasFeedback({ verdict: "cut" })).toBe(false);
    expect(hasFeedback({ note: "   " })).toBe(false);
    expect(hasFeedback({ problems: ["bugs"] })).toBe(true);
    expect(hasFeedback({ note: "Controls lag" })).toBe(true);
  });
});

describe("FeedbackStore", () => {
  const saved: SavedFeedback = {
    puzzleNumber: 3,
    gameId: "price-check",
    gameVersion: "0.2.0",
    updatedAt: "t",
    problems: ["bugs"],
  };

  it("round-trips feedback per puzzle", () => {
    const store = new FeedbackStore(new MemoryStore());
    expect(store.get(3)).toBeNull();
    store.save(saved);
    store.save({ ...saved, puzzleNumber: 4, verdict: "cut" });
    expect(store.get(3)).toEqual(saved);
    // The day's other puzzles keep their own feedback.
    expect(store.get(3, 2)).toBeNull();
    store.save({ ...saved, slot: 2, gameId: "other", verdict: "cut" });
    expect(store.get(3, 2)).toMatchObject({ slot: 2, gameId: "other", verdict: "cut" });
    expect(store.get(3)).toEqual(saved);
    expect(store.get(4)?.verdict).toBe("cut");
  });

  it("ignores corrupt storage and drops malformed answers", () => {
    const kv = new MemoryStore();
    const store = new FeedbackStore(kv);
    kv.setItem("dg:v2:playtest", "{nope");
    expect(store.get(3)).toBeNull();
    kv.setItem(
      "dg:v2:playtest",
      JSON.stringify({
        3: { ...saved, problems: ["bugs", "meh", "clone", "bugs"], verdict: "keep" },
        4: { ...saved, puzzleNumber: 5 },
        6: "x",
      }),
    );
    expect(store.get(3)).toEqual({ ...saved, problems: ["bugs", "clone"] });
    expect(store.get(4)).toBeNull();
    expect(store.get(6)).toBeNull();
  });
});

describe("issue form", () => {
  it("matches the field ids, labels and label the site relies on", () => {
    const fields = [...formYaml.matchAll(/\n {4}id: (\S+)\n {4}attributes:\n {6}label: (.+)\n/g)].map((m) => ({
      id: m[1],
      label: m[2]?.trim(),
    }));
    expect(fields).toEqual(expect.arrayContaining(Object.values(FEEDBACK_FIELDS)));
    expect(fields).toHaveLength(Object.keys(FEEDBACK_FIELDS).length);
    expect(formYaml).toContain(`labels: ["${FEEDBACK_LABEL}"]`);
  });
});

describe("parseFeedbackIssueBody", () => {
  it("reads back what the panel prefilled", () => {
    const body = bodyFromUrl(feedbackIssueUrl("o/r", answers, context)).replace(/\n/g, "\r\n");
    expect(parseFeedbackIssueBody(body)).toEqual({
      ...context,
      problems: ["not-fun", "too-long"],
      verdict: "cut",
      note: "Dragged on after the third round.",
    });
  });

  it("tolerates hand-written answers and skips missing ones", () => {
    const body = [
      "### What's off?\n\n- bugs\n- feels like a CLONE, nonsense",
      "### Fix or cut?\n\nkeep it",
      "### Note\n\nLine one\n\n### My own heading\n\nstill the note",
      "### Game id\n\n`Tip-The-Scale`",
      "### Score (0-100)\n\n140",
    ].join("\n\n");
    expect(parseFeedbackIssueBody(body)).toEqual({
      gameId: "tip-the-scale",
      problems: ["bugs", "clone"],
      note: "Line one\n\n### My own heading\n\nstill the note",
    });
    expect(parseProblems("Too easy; too hard")).toEqual(["too-easy", "too-hard"]);
  });

  it("rejects issues without a valid game id", () => {
    expect(parseFeedbackIssueBody("### Fix or cut?\n\nCut")).toBeNull();
    expect(parseFeedbackIssueBody("### Game id\n\n../etc")).toBeNull();
  });
});

describe("summarizeFeedback", () => {
  let n = 0;
  const issue = (author: string, createdAt: string, report: Partial<FeedbackIssue["report"]> & { gameId: string }): FeedbackIssue => ({
    number: ++n,
    url: `https://github.com/o/r/issues/${n}`,
    author,
    createdAt,
    report: { problems: [], ...report },
  });

  it("treats unreported games as keeps and counts each tester's latest report", () => {
    const issues = [
      issue("ana", "2026-12-16T10:00:00Z", { gameId: "time-warp", gameVersion: "0.2.1", problems: ["bugs"], verdict: "fix", note: "drag broke" }),
      issue("ana", "2026-12-17T10:00:00Z", { gameId: "time-warp", gameVersion: "0.2.2", problems: ["too-long"], verdict: "cut", note: "Still too long" }),
      issue("bo", "2026-12-16T12:00:00Z", { gameId: "time-warp", gameVersion: "0.2.1", problems: ["too-long", "not-fun"] }),
      issue("cy", "2026-12-16T14:00:00Z", { gameId: "old-game", gameTitle: "Old Game", puzzleNumber: 9, verdict: "cut" }),
    ];
    const games = [
      { gameId: "time-warp", gameTitle: "Time Warp", puzzleNumber: 1 },
      { gameId: "price-check", gameTitle: "Price Check", puzzleNumber: 2 },
    ];
    const [timeWarp, priceCheck, oldGame] = summarizeFeedback(issues, games);

    expect(timeWarp).toEqual({
      gameId: "time-warp",
      gameTitle: "Time Warp",
      puzzleNumber: 1,
      reports: 2,
      testers: ["bo", "ana"],
      issues: [1, 2, 3],
      versions: ["0.2.1", "0.2.2"],
      problems: { "not-fun": 1, "confusing-rules": 0, "too-easy": 0, "too-hard": 0, bugs: 0, clone: 0, "too-long": 2 },
      verdicts: { fix: 1, cut: 1 },
      leaning: "split",
      notes: [{ text: "Still too long", author: "ana", issue: 2, url: "https://github.com/o/r/issues/2", version: "0.2.2" }],
      lastAt: "2026-12-17T10:00:00Z",
    });
    expect(priceCheck).toMatchObject({ gameId: "price-check", reports: 0, leaning: "keep", lastAt: null, notes: [] });
    expect(oldGame).toMatchObject({ gameId: "old-game", gameTitle: "Old Game", puzzleNumber: 9, leaning: "cut" });
  });
});
