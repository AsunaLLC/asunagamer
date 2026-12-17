"use client";

import {
  FEEDBACK_NOTE_MAX,
  FEEDBACK_PROBLEMS,
  type FeedbackProblem,
  fitFeedbackNote,
  PROBLEM_LABELS,
  type SpeedrunFeedback,
  type Verdict,
  VERDICTS,
} from "@purrhaps/core";
import { useId } from "react";
import "@/feedback/feedback.css";

/** What the tester has said about one game so far. Keep unless it has a problem or a note. */
export interface Draft {
  problems: FeedbackProblem[];
  verdict: Verdict;
  note: string;
}

export const EMPTY_DRAFT: Draft = { problems: [], verdict: "fix", note: "" };

export function draftFrom(feedback: SpeedrunFeedback | undefined): Draft {
  if (!feedback || feedback.verdict === "keep") return { ...EMPTY_DRAFT, note: feedback?.note ?? "" };
  return { problems: feedback.problems, verdict: feedback.verdict, note: feedback.note ?? "" };
}

export const draftSaysSomething = (d: Draft) => d.problems.length > 0 || d.note.trim().length > 0;

/** The feedback to save for a draft: Keep, unless the tester said something's off. */
export function feedbackFrom(draft: Draft, now = new Date()): SpeedrunFeedback {
  const note = draft.note.trim();
  return {
    verdict: draftSaysSomething(draft) ? draft.verdict : "keep",
    problems: draftSaysSomething(draft) ? draft.problems : [],
    ...(note ? { note } : {}),
    updatedAt: now.toISOString(),
  };
}

interface FormProps {
  title: string;
  draft: Draft;
  onDraft(draft: Draft): void;
  open: boolean;
  onToggle(): void;
}

/**
 * "Something off": collapsed by default, since every game is a keep. Opens
 * the same problems, Fix or Cut and note as the results screen's playtest
 * feedback.
 */
export function FeedbackForm({ title, draft, onDraft, open, onToggle }: FormProps) {
  const id = useId();
  const toggle = (problem: FeedbackProblem) =>
    onDraft({
      ...draft,
      problems: FEEDBACK_PROBLEMS.filter((p) => (p === problem ? !draft.problems.includes(p) : draft.problems.includes(p))),
    });

  return (
    <div className="feedback speedrun-feedback">
      <button type="button" className="feedback-toggle" aria-expanded={open} aria-controls={`${id}-form`} onClick={onToggle}>
        Something off
        <svg className="feedback-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div id={`${id}-form`} className="feedback-form speedrun-form" role="region" aria-label="What's off">
          <div className="feedback-q" role="group" aria-labelledby={`${id}-problems`}>
            <span id={`${id}-problems`} className="feedback-q-label">
              What&apos;s wrong with {title}?
            </span>
            <div className="feedback-problems">
              {FEEDBACK_PROBLEMS.map((problem) => (
                <label key={problem} className="feedback-chip">
                  <input type="checkbox" checked={draft.problems.includes(problem)} onChange={() => toggle(problem)} />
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
                  <input type="radio" name={`${id}-verdict`} checked={draft.verdict === v} onChange={() => onDraft({ ...draft, verdict: v })} />
                  <span>{v === "fix" ? "Fix it" : "Cut the game"}</span>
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
              value={draft.note}
              placeholder="What went wrong? What would make it better?"
              onChange={(e) => onDraft({ ...draft, note: fitFeedbackNote(e.target.value) })}
            />
          </label>
        </div>
      )}
    </div>
  );
}

/** "Keep, next", "Save, finish": what the step's main button does. */
export function nextLabel(draft: Draft, finished: boolean, last: boolean): string {
  return `${draftSaysSomething(draft) ? "Save" : finished ? "Keep" : "Skip"}, ${last ? "finish" : "next"}`;
}

interface SkipProps extends FormProps {
  last: boolean;
  onNext(): void;
  onCancel(): void;
  status: string;
}

/** Skipping a game without finishing it: the same feedback step, then on. */
export function SkipSheet({ last, onNext, onCancel, status, ...form }: SkipProps) {
  return (
    <section className="speedrun-sheet" aria-label="Skip feedback">
      <div className="speedrun-sheet-head">
        <p className="speedrun-result">Skipping {form.title}</p>
        <button type="button" className="text-button speedrun-cancel" onClick={onCancel}>
          Back to game
        </button>
      </div>
      <FeedbackForm {...form} />
      <button type="button" className="primary-button speedrun-next" onClick={onNext}>
        {nextLabel(form.draft, false, last)}
      </button>
      <p className="speedrun-status" role="status">
        {status}
      </p>
    </section>
  );
}
