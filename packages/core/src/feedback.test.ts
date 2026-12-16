import { describe, expect, it } from "vitest";
import formYaml from "../../../.github/ISSUE_TEMPLATE/game-feedback.yml?raw";
import {
  type CompleteFeedbackAnswers,
  FEEDBACK_FIELDS,
  FEEDBACK_LABEL,
  FEEDBACK_NOTE_MAX,
  FEEDBACK_NOTE_URL_BUDGET,
  type FeedbackContext,
  feedbackIssueUrl,
  FeedbackStore,
  fitFeedbackNote,
  isFeedbackComplete,
  type SavedFeedback,
} from "./feedback";
import { type FeedbackIssue, parseFeedbackIssueBody, summarizeFeedback } from "./feedback-report";
import { MemoryStore } from "./results";

const answers: CompleteFeedbackAnswers = {
  fun: 4,
  again: true,
  difficulty: "about-right",
  rulesClear: false,
  verdict: "fix",
  note: "  The clue about yarn was great.  ",
};

const context: FeedbackContext = {
  gameId: "pounce",
  gameTitle: "Pounce",
  gameVersion: "0.2.0",
  puzzleNumber: 1,
  outcome: "won",
  resultLabel: "2/6",
  score: 88,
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
      title: "[feedback] pounce #1: Fix, fun 4/5",
      verdict: "Fix",
      fun: "4/5",
      again: "Yes",
      difficulty: "About right",
      rules: "No",
      note: "The clue about yarn was great.",
      game: "pounce",
      game_title: "Pounce",
      version: "0.2.0",
      puzzle: "1",
      outcome: "Won",
      result: "2/6",
      score: "88",
      commit: "abc123",
    });
  });

  it("omits empty fields, caps the note and rejects odd repositories", () => {
    const url = new URL(
      feedbackIssueUrl("o/r", { ...answers, note: "x".repeat(FEEDBACK_NOTE_MAX + 50) }, { ...context, siteCommit: "" }),
    );
    expect(url.searchParams.has("commit")).toBe(false);
    expect(url.searchParams.get("note")).toHaveLength(FEEDBACK_NOTE_MAX);
    expect(() => feedbackIssueUrl("not a repo", answers, context)).toThrow();
    expect(() => feedbackIssueUrl("o/r/../x", answers, context)).toThrow();
  });
});

describe("fitFeedbackNote", () => {
  it("keeps long non-ASCII notes inside GitHub's URL limit without splitting characters", () => {
    const cjk = "猫".repeat(FEEDBACK_NOTE_MAX);
    const url = feedbackIssueUrl("AsunaLLC/asunagamer", { ...answers, note: cjk }, context);
    expect(url.length).toBeLessThan(6000);
    expect(new URL(url).searchParams.get("note")).toBe("猫".repeat(FEEDBACK_NOTE_URL_BUDGET / 9));

    const paws = fitFeedbackNote("\u{1F43E}".repeat(FEEDBACK_NOTE_MAX));
    expect(paws).toBe("\u{1F43E}".repeat(FEEDBACK_NOTE_URL_BUDGET / 12));
    expect(fitFeedbackNote("short note")).toBe("short note");
  });
});

describe("isFeedbackComplete", () => {
  it("needs every quick answer but not the note", () => {
    expect(isFeedbackComplete({ ...answers, note: undefined })).toBe(true);
    expect(isFeedbackComplete({ ...answers, rulesClear: undefined })).toBe(false);
    expect(isFeedbackComplete({})).toBe(false);
  });
});

describe("FeedbackStore", () => {
  const saved: SavedFeedback = { puzzleNumber: 3, gameId: "price-check", gameVersion: "0.2.0", updatedAt: "t", fun: 5 };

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
    kv.setItem("dg:v2:feedback", "{nope");
    expect(store.get(3)).toBeNull();
    kv.setItem(
      "dg:v2:feedback",
      JSON.stringify({ 3: { ...saved, fun: 9, verdict: "maybe", again: "yes" }, 4: { ...saved, puzzleNumber: 5 }, 6: "x" }),
    );
    expect(store.get(3)).toEqual({ ...saved, fun: undefined });
    expect(store.get(3)).not.toHaveProperty("verdict");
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
      ...answers,
      note: "The clue about yarn was great.",
    });
  });

  it("tolerates hand-written answers and skips missing ones", () => {
    const body = [
      "### Verdict\n\nkeep it!",
      "### Fun (1-5)\n\n5 - loved it",
      "### Play again tomorrow?\n\n_No response_",
      "### Difficulty\n\ntoo hard",
      "### Note\n\nLine one\n\n### My own heading\n\nstill the note",
      "### Game id\n\n`Tip-The-Scale`",
      "### Score (0-100)\n\n140",
    ].join("\n\n");
    expect(parseFeedbackIssueBody(body)).toEqual({
      gameId: "tip-the-scale",
      verdict: "keep",
      fun: 5,
      difficulty: "too-hard",
      note: "Line one\n\n### My own heading\n\nstill the note",
    });
  });

  it("rejects issues without a valid game id", () => {
    expect(parseFeedbackIssueBody("### Verdict\n\nKeep")).toBeNull();
    expect(parseFeedbackIssueBody("### Game id\n\n../etc")).toBeNull();
  });
});

describe("summarizeFeedback", () => {
  let n = 0;
  const issue = (author: string, createdAt: string, report: FeedbackIssue["report"]): FeedbackIssue => ({
    number: ++n,
    url: `https://github.com/o/r/issues/${n}`,
    author,
    createdAt,
    report,
  });

  it("counts each tester's latest issue per game and tallies the answers", () => {
    const issues = [
      issue("ana", "2026-12-16T10:00:00Z", { gameId: "pounce", puzzleNumber: 1, gameVersion: "0.1.0", fun: 2, verdict: "cut", note: "old take" }),
      issue("ana", "2026-12-17T10:00:00Z", {
        gameId: "pounce",
        puzzleNumber: 1,
        gameTitle: "Pounce",
        gameVersion: "0.2.0",
        fun: 4,
        again: true,
        rulesClear: true,
        difficulty: "about-right",
        verdict: "keep",
        note: "Much better",
      }),
      issue("bo", "2026-12-16T12:00:00Z", { gameId: "pounce", puzzleNumber: 1, gameVersion: "0.1.0", fun: 5, again: false, difficulty: "too-hard", verdict: "fix" }),
      issue("bo", "2026-12-16T13:00:00Z", { gameId: "fat-cat", puzzleNumber: 12, fun: 3 }),
      issue("cy", "2026-12-16T14:00:00Z", { gameId: "odd-one-out", fun: 1, verdict: "cut" }),
    ];
    const [pounce, fatCat, oddOneOut] = summarizeFeedback(issues);

    expect(pounce).toEqual({
      gameId: "pounce",
      gameTitle: "Pounce",
      puzzleNumber: 1,
      versions: ["0.1.0", "0.2.0"],
      responses: 2,
      testers: ["bo", "ana"],
      issues: [1, 2, 3],
      funAverage: 4.5,
      playAgainPct: 50,
      rulesClearPct: 100,
      verdicts: { keep: 1, fix: 1, cut: 0 },
      difficulty: { "too-easy": 0, "about-right": 1, "too-hard": 1 },
      leaning: "split",
      notes: [{ text: "Much better", author: "ana", issue: 2, url: "https://github.com/o/r/issues/2", version: "0.2.0" }],
      lastAt: "2026-12-17T10:00:00Z",
    });
    expect(fatCat).toMatchObject({ gameId: "fat-cat", responses: 1, funAverage: 3, playAgainPct: null, leaning: null });
    expect(oddOneOut).toMatchObject({ gameId: "odd-one-out", leaning: "cut" });
    expect(oddOneOut).not.toHaveProperty("puzzleNumber");
  });
});
