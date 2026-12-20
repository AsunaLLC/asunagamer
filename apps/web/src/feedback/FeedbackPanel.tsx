"use client";

import {
  DEFAULT_VERDICT,
  FEEDBACK_NOTE_MAX,
  FEEDBACK_PROBLEMS,
  type FeedbackAnswers,
  type FeedbackProblem,
  feedbackIssueUrl,
  fitFeedbackNote,
  formatResultScore,
  hasFeedback,
  normalizedScore,
  PROBLEM_LABELS,
  type PuzzleResult,
  type SlotManifest,
  type SavedFeedback,
  type Verdict,
  VERDICT_LABELS,
  VERDICTS,
} from "@purrhaps/core";
import { useEffect, useId, useState } from "react";
import { FEEDBACK_ENABLED } from "@/lib/config";
import { FEEDBACK_REPO, getFeedbackStore, SITE_COMMIT } from "./store";
import "./feedback.css";

/** What was played: a daily puzzle (number and slot) or a random spin level (`<game-id>/<level-id>`). */
export type FeedbackTarget = { puzzleNumber: number; slot: number } | { level: string };

interface Props {
  /** The puzzle this result belongs to. */
  manifest: SlotManifest;
  result: Pick<PuzzleResult, "outcome" | "tries" | "maxTries" | "scoreLabel" | "score">;
  target: FeedbackTarget;
}

/**
 * Playtest feedback on the results screen, where FEEDBACK_ENABLED is on
 * (staging). Elsewhere it renders nothing: no control, no gap.
 */
export function FeedbackPanel(props: Props) {
  return FEEDBACK_ENABLED ? <Panel {...props} /> : null;
}

/**
 * Every game counts as a keep, so this stays a small "Something off?" control
 * until a tester opens it to say what's wrong. Answers are saved on the device
 * as they go; "Send" opens a prefilled GitHub issue.
 */
function Panel({ manifest, result, target }: Props) {
  const [feedback, setFeedback] = useState<SavedFeedback | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const id = useId();

  const level = "level" in target ? target.level : undefined;
  const puzzleNumber = "level" in target ? undefined : target.puzzleNumber;
  const slot = "level" in target ? undefined : target.slot;

  useEffect(() => {
    const store = getFeedbackStore();
    const saved = level !== undefined ? store.getLevel(level) : store.get(puzzleNumber!, slot);
    setFeedback(saved && saved.gameId === manifest.game.id ? saved : null);
    setReady(true);
  }, [level, puzzleNumber, slot, manifest.game.id]);

  const problems = feedback?.problems ?? [];
  const verdict = feedback?.verdict ?? DEFAULT_VERDICT;

  const update = (patch: FeedbackAnswers) => {
    setFeedback(
      getFeedbackStore().save({
        ...feedback,
        verdict,
        ...patch,
        ...(level !== undefined ? { level } : { puzzleNumber, slot }),
        gameId: manifest.game.id,
        gameVersion: manifest.game.version,
        updatedAt: new Date().toISOString(),
      }),
    );
  };

  const toggleProblem = (problem: FeedbackProblem) =>
    update({ problems: problems.includes(problem) ? problems.filter((p) => p !== problem) : [...problems, problem] });

  const markSent = () => {
    if (feedback) setFeedback(getFeedbackStore().save({ ...feedback, sentAt: new Date().toISOString() }));
  };

  const canSend = feedback !== null && hasFeedback(feedback);
  const url =
    feedback && canSend
      ? feedbackIssueUrl(FEEDBACK_REPO, feedback, {
          gameId: manifest.game.id,
          gameTitle: manifest.title,
          gameVersion: manifest.game.version,
          ...(level !== undefined ? { level } : { puzzleNumber }),
          outcome: result.outcome,
          resultLabel: formatResultScore(result),
          score: normalizedScore(result),
          siteCommit: SITE_COMMIT,
        })
      : null;

  return (
    <div className="feedback">
      <button
        type="button"
        className="feedback-toggle"
        aria-expanded={open}
        aria-controls={`${id}-form`}
        onClick={() => setOpen((o) => !o)}
      >
        Something off? Tell us
        <svg className="feedback-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {!open && ready && feedback && canSend && (
        <p className="feedback-badge">{feedback.sentAt ? `Opened on GitHub ${shortDate(feedback.sentAt)}` : "Draft saved on this device"}</p>
      )}

      {open && (
        <section id={`${id}-form`} className="feedback-form" aria-label="Playtest feedback">
          <div className="feedback-head">
            <span className="feedback-tag">Playtest feedback</span>
            <h3>What&apos;s off with {manifest.title}?</h3>
          </div>
          <p className="feedback-intro">Every game counts as a keep unless you tell us. Pick anything that applies.</p>

          <div className="feedback-q" role="group" aria-labelledby={`${id}-problems`}>
            <span id={`${id}-problems`} className="feedback-q-label">
              What&apos;s wrong?
            </span>
            <div className="feedback-problems">
              {FEEDBACK_PROBLEMS.map((problem) => (
                <label key={problem} className="feedback-chip">
                  <input type="checkbox" checked={problems.includes(problem)} onChange={() => toggleProblem(problem)} />
                  <span>
                    <svg className="feedback-check" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                      <path d="M3 7.5l2.5 2.5L11 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {PROBLEM_LABELS[problem]}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="feedback-q" role="radiogroup" aria-labelledby={`${id}-verdict`}>
            <span id={`${id}-verdict`} className="feedback-q-label">
              What should happen?
            </span>
            <div className="feedback-options">
              {VERDICTS.map((v: Verdict) => (
                <label key={v} className="feedback-chip" data-value={v}>
                  <input type="radio" name={`${id}-verdict`} checked={verdict === v} onChange={() => update({ verdict: v })} />
                  <span>{v === "fix" ? `${VERDICT_LABELS[v]} it` : `${VERDICT_LABELS[v]} the game`}</span>
                </label>
              ))}
            </div>
          </div>

          <label className="feedback-note">
            <span>
              Note <span className="feedback-optional">(optional)</span>
            </span>
            <textarea
              rows={2}
              maxLength={FEEDBACK_NOTE_MAX}
              value={feedback?.note ?? ""}
              placeholder="What went wrong? What would make it better?"
              onChange={(e) => update({ note: fitFeedbackNote(e.target.value) })}
            />
          </label>

          <div className="feedback-send-row">
            {url ? (
              <a className="primary-button feedback-send" href={url} target="_blank" rel="noopener noreferrer" onClick={markSent}>
                {feedback?.sentAt ? "Send again on GitHub" : "Send on GitHub"}
              </a>
            ) : (
              <button type="button" className="primary-button feedback-send" disabled>
                Send on GitHub
              </button>
            )}
            <p className="feedback-status" role="status">
              {ready ? statusText(feedback, canSend) : ""}
            </p>
          </div>
        </section>
      )}
    </div>
  );
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function statusText(feedback: SavedFeedback | null, canSend: boolean): string {
  if (feedback?.sentAt && canSend) {
    const when = shortDate(feedback.sentAt);
    return feedback.updatedAt > feedback.sentAt
      ? `Changed since you opened it on GitHub (${when}). Send again to update it.`
      : `Opened on GitHub ${when}. Press Create there to post it.`;
  }
  if (canSend) return "Saved on this device. Send opens a public GitHub issue (needs a GitHub login).";
  return "Pick what's wrong or add a note to send it.";
}
