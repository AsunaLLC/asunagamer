"use client";

import {
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  FEEDBACK_NOTE_MAX,
  type FeedbackAnswers,
  feedbackIssueUrl,
  fitFeedbackNote,
  formatResultScore,
  FUN_LABELS,
  FUN_RATINGS,
  type FunRating,
  isFeedbackComplete,
  normalizedScore,
  type PuzzleResult,
  type SlotManifest,
  slotOf,
  type SavedFeedback,
  VERDICT_LABELS,
  VERDICTS,
} from "@purrhaps/core";
import { useEffect, useId, useState } from "react";
import { FEEDBACK_REPO, getFeedbackStore, SITE_COMMIT } from "./store";
import "./feedback.css";

interface Props {
  /** The day's puzzle this result belongs to. */
  manifest: SlotManifest;
  result: PuzzleResult;
}

interface Option<T> {
  value: T;
  label: string;
  ariaLabel?: string;
}

const YES_NO: Option<boolean>[] = [
  { value: true, label: "Yes" },
  { value: false, label: "No" },
];

const FUN_OPTIONS: Option<FunRating>[] = FUN_RATINGS.map((n) => ({
  value: n,
  label: String(n),
  ariaLabel: `${n} out of 5, ${FUN_LABELS[n]}`,
}));

/**
 * Playtest feedback on the results screen: five quick taps and an optional
 * note, saved on the device as you go. "Send" opens a prefilled GitHub issue.
 */
export function FeedbackPanel({ manifest, result }: Props) {
  const [feedback, setFeedback] = useState<SavedFeedback | null>(null);
  const [ready, setReady] = useState(false);
  const id = useId();

  useEffect(() => {
    const saved = getFeedbackStore().get(result.puzzleNumber, slotOf(result));
    setFeedback(saved && saved.gameId === manifest.game.id ? saved : null);
    setReady(true);
  }, [result, manifest.game.id]);

  const update = (patch: FeedbackAnswers) => {
    setFeedback(
      getFeedbackStore().save({
        ...feedback,
        ...patch,
        puzzleNumber: result.puzzleNumber,
        slot: slotOf(result),
        gameId: manifest.game.id,
        gameVersion: manifest.game.version,
        updatedAt: new Date().toISOString(),
      }),
    );
  };

  const markSent = () => {
    if (feedback) setFeedback(getFeedbackStore().save({ ...feedback, sentAt: new Date().toISOString() }));
  };

  const url =
    feedback && isFeedbackComplete(feedback)
      ? feedbackIssueUrl(FEEDBACK_REPO, feedback, {
          gameId: manifest.game.id,
          gameTitle: manifest.title,
          gameVersion: manifest.game.version,
          puzzleNumber: result.puzzleNumber,
          outcome: result.outcome,
          resultLabel: formatResultScore(result),
          score: normalizedScore(result),
          siteCommit: SITE_COMMIT,
        })
      : null;

  return (
    <section className="feedback" aria-label="Playtest feedback">
      <div className="feedback-head">
        <span className="feedback-tag">Playtest feedback</span>
        <h3>Rate {manifest.title}</h3>
      </div>
      <p className="feedback-intro">Help Mewtex learn what&apos;s actually fun. Five quick taps.</p>

      <Choices
        name={`${id}-fun`}
        label="How fun was it?"
        options={FUN_OPTIONS}
        value={feedback?.fun}
        onChange={(fun) => update({ fun })}
      />
      <div className="feedback-scale" aria-hidden="true">
        <span>{FUN_LABELS[1]}</span>
        <span>{FUN_LABELS[5]}</span>
      </div>
      <Choices
        inline
        name={`${id}-again`}
        label="Would you play this again tomorrow?"
        options={YES_NO}
        value={feedback?.again}
        onChange={(again) => update({ again })}
      />
      <Choices
        name={`${id}-difficulty`}
        label="Difficulty"
        options={DIFFICULTIES.map((d) => ({ value: d, label: DIFFICULTY_LABELS[d] }))}
        value={feedback?.difficulty}
        onChange={(difficulty) => update({ difficulty })}
      />
      <Choices
        inline
        name={`${id}-rules`}
        label="Were the rules clear?"
        options={YES_NO}
        value={feedback?.rulesClear}
        onChange={(rulesClear) => update({ rulesClear })}
      />
      <Choices
        name={`${id}-verdict`}
        label="Verdict"
        options={VERDICTS.map((v) => ({ value: v, label: VERDICT_LABELS[v] }))}
        value={feedback?.verdict}
        onChange={(verdict) => update({ verdict })}
      />

      <label className="feedback-note">
        <span>
          Note <span className="feedback-optional">(optional)</span>
        </span>
        <textarea
          rows={2}
          maxLength={FEEDBACK_NOTE_MAX}
          value={feedback?.note ?? ""}
          placeholder="What worked? What would make it more fun?"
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
          {ready ? statusText(feedback, url !== null) : ""}
        </p>
      </div>
    </section>
  );
}

function statusText(feedback: SavedFeedback | null, complete: boolean): string {
  if (feedback?.sentAt) {
    const when = new Date(feedback.sentAt).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    return feedback.updatedAt > feedback.sentAt
      ? `Changed since you opened it on GitHub (${when}). Send again to update it.`
      : `Opened on GitHub ${when}. Press Create there to post it.`;
  }
  if (complete) return "Saved on this device. Send opens a public GitHub issue (needs a GitHub login).";
  return "Saved on this device as you tap. Answer the five quick questions to send it.";
}

function Choices<T extends string | number | boolean>({
  name,
  label,
  options,
  value,
  onChange,
  inline = false,
}: {
  name: string;
  label: string;
  options: Option<T>[];
  value: T | undefined;
  onChange(value: T): void;
  inline?: boolean;
}) {
  const labelId = `${name}-label`;
  return (
    <div className={inline ? "feedback-q feedback-q-inline" : "feedback-q"}>
      <span id={labelId} className="feedback-q-label">
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={labelId} className="feedback-options">
        {options.map((option) => (
          <label key={String(option.value)} className="feedback-chip" data-value={String(option.value)}>
            <input
              type="radio"
              name={name}
              checked={value === option.value}
              aria-label={option.ariaLabel}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
