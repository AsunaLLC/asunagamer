"use client";

import {
  DEFAULT_VERDICT,
  FEEDBACK_NOTE_MAX,
  FEEDBACK_PROBLEMS,
  type FeedbackAnswers,
  type FeedbackProblem,
  feedbackRow,
  fitFeedbackNote,
  hasFeedback,
  PROBLEM_LABELS,
  type SlotManifest,
  type SavedFeedback,
  type Verdict,
  VERDICT_LABELS,
  VERDICTS,
} from "@purrhaps/core";
import { useEffect, useId, useState } from "react";
import { FEEDBACK_ENABLED, IS_STAGING } from "@/lib/config";
import { sendFeedback } from "./send";
import { getFeedbackStore } from "./store";
import "./feedback.css";

/** What was played: a daily puzzle (number and slot) or a random spin level (`<game-id>/<level-id>`). */
export type FeedbackTarget = { puzzleNumber: number; slot: number } | { level: string };

interface Props {
  /** The puzzle this result belongs to. */
  manifest: SlotManifest;
  target: FeedbackTarget;
}

/**
 * Playtest feedback on the results screen, wherever FEEDBACK_ENABLED is on
 * (Supabase configured). Elsewhere it renders nothing: no control, no gap.
 */
export function FeedbackPanel(props: Props) {
  return FEEDBACK_ENABLED ? <Panel {...props} /> : null;
}

/**
 * Every game counts as a keep, so this stays a small "Something off?" control
 * until a tester opens it to say what's wrong. Answers are saved on the device
 * as they go; "Send" stores them in the feedback table, once per puzzle.
 */
function Panel({ manifest, target }: Props) {
  const [feedback, setFeedback] = useState<SavedFeedback | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState<"idle" | "sending" | "failed">("idle");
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
    if (sending === "failed") setSending("idle");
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

  const sent = feedback?.submittedAt !== undefined;
  const locked = sent || sending === "sending";
  const row = feedback
    ? feedbackRow(
        feedback,
        { gameId: manifest.game.id, gameVersion: manifest.game.version, puzzleId: level ?? manifest.puzzleId },
        IS_STAGING ? "staging" : "production",
      )
    : null;
  const canSend = row !== null && !locked;

  const send = async () => {
    if (!feedback || !row || locked) return;
    setSending("sending");
    if (await sendFeedback(row)) {
      setFeedback(getFeedbackStore().save({ ...feedback, submittedAt: new Date().toISOString() }));
      setSending("idle");
    } else {
      setSending("failed");
    }
  };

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
      {!open && ready && feedback && hasFeedback(feedback) && (
        <p className="feedback-badge">{feedback.submittedAt ? `Sent ${shortDate(feedback.submittedAt)}` : "Draft saved on this device"}</p>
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
                  <input type="checkbox" checked={problems.includes(problem)} disabled={locked} onChange={() => toggleProblem(problem)} />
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
                  <input type="radio" name={`${id}-verdict`} checked={verdict === v} disabled={locked} onChange={() => update({ verdict: v })} />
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
              readOnly={locked}
              placeholder="What went wrong? What would make it better?"
              onChange={(e) => update({ note: fitFeedbackNote(e.target.value) })}
            />
          </label>

          <div className="feedback-send-row">
            <button
              type="button"
              className="primary-button feedback-send"
              disabled={!canSend}
              aria-busy={sending === "sending" || undefined}
              onClick={() => void send()}
            >
              {sent ? "Sent" : "Send"}
            </button>
            <p className="feedback-status" role="status">
              {ready ? statusText(feedback, row !== null, sending) : ""}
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

function statusText(feedback: SavedFeedback | null, sayable: boolean, sending: "idle" | "sending" | "failed"): string {
  if (feedback?.submittedAt) return `Sent ${shortDate(feedback.submittedAt)}. Thanks, we read every one.`;
  if (sending === "sending") return "Sending...";
  if (sending === "failed") return "Couldn't send it. Your answers are kept; try again soon.";
  if (sayable) return "Saved on this device. Send shares it with our team only.";
  return "Pick what's wrong or add a note to send it.";
}
