import { parsePuzzleResult, planSync, type PuzzleResult, puzzleIdOf, sinceProgressReset } from "@purrhaps/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect } from "react";
import { getResultStore } from "./storage";
import { trackError } from "./events";
import { getSupabase } from "./supabase";

/**
 * Keeps a signed-in player's finished results in step with their account.
 * The device stays the source the UI reads from; the account is a backup that
 * other devices merge in. Earliest finish wins on both sides (see planSync and
 * the merge_results database function).
 */

export const RESULTS_CHANGED = "purrhaps:results-changed";

interface ResultRow {
  puzzle_id: string;
  game_id: string;
  puzzle_number: number;
  slot: number | null;
  game_title: string | null;
  outcome: string;
  tries: number;
  max_tries: number;
  share_body: string;
  score_label: string | null;
  score: number | null;
  perfect: boolean | null;
  completed_at: string;
}

function toRow(r: PuzzleResult): ResultRow {
  return {
    puzzle_id: puzzleIdOf(r),
    game_id: r.gameId,
    puzzle_number: r.puzzleNumber,
    slot: r.slot ?? null,
    game_title: r.gameTitle ?? null,
    outcome: r.outcome,
    tries: r.tries,
    max_tries: r.maxTries,
    share_body: r.shareBody,
    score_label: r.scoreLabel ?? null,
    score: r.score ?? null,
    perfect: r.perfect ?? null,
    completed_at: r.completedAt,
  };
}

/** Rows come from the network, so they go through the same validation as anything else. */
function fromRow(row: unknown): PuzzleResult | null {
  if (typeof row !== "object" || row === null) return null;
  const r = row as Record<string, unknown>;
  return parsePuzzleResult({
    puzzleNumber: r.puzzle_number,
    // The first puzzle of a game is stored locally without a puzzleId.
    puzzleId: r.puzzle_id === r.game_id ? null : r.puzzle_id,
    slot: r.slot,
    gameTitle: r.game_title,
    gameId: r.game_id,
    outcome: r.outcome,
    tries: r.tries,
    maxTries: r.max_tries,
    shareBody: r.share_body,
    scoreLabel: r.score_label,
    score: r.score,
    perfect: r.perfect,
    completedAt: r.completed_at,
  });
}

async function upload(supabase: SupabaseClient, results: readonly PuzzleResult[]): Promise<void> {
  if (results.length === 0) return;
  const { error } = await supabase.rpc("merge_results", { rows: results.map(toRow) });
  if (error) throw new Error(`Could not save results to your account: ${error.message}`);
}

async function signedInClient(): Promise<{ supabase: SupabaseClient; userId: string } | null> {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session ? { supabase, userId: data.session.user.id } : null;
}

async function runSync(): Promise<void> {
  const signedIn = await signedInClient();
  if (!signedIn) return;
  const { supabase, userId } = signedIn;

  const remote = await supabase.from("results").select("*").eq("user_id", userId);
  if (remote.error) throw new Error(`Could not load your account's results: ${remote.error.message}`);
  // Results from before the launch reset (pre-launch testing) never come back or go up.
  const remoteResults = (remote.data as unknown[])
    .map(fromRow)
    .filter((r): r is PuzzleResult => r !== null && sinceProgressReset(r));

  const store = getResultStore();
  const plan = planSync(store.all().filter(sinceProgressReset), remoteResults);
  // Update the device first: it never depends on the upload succeeding.
  if (store.mergeEarliest(plan.merged) > 0) notifyResultsChanged();
  await upload(supabase, plan.upload);
}

let inFlight: Promise<void> | null = null;

/** Two-way sync. Concurrent calls share one run. Resolves without doing anything for guests. */
export function syncResults(): Promise<void> {
  inFlight ??= runSync().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/**
 * Send one newly finished result to the account. Best effort: if it fails,
 * the next sync (every page load while signed in) uploads it.
 */
export function pushResult(result: PuzzleResult): void {
  if (!sinceProgressReset(result)) return;
  void signedInClient()
    .then((signedIn) => signedIn && upload(signedIn.supabase, [result]))
    .catch((err: unknown) => {
      console.warn(err);
      trackError("sync", err instanceof Error ? err.message : String(err));
    });
}

export function notifyResultsChanged(): void {
  window.dispatchEvent(new Event(RESULTS_CHANGED));
}

/**
 * Call `onChange` whenever results on this device change from outside the
 * current page (a sync brought some in, or a sign-out cleared them).
 */
export function useResultsChanged(onChange: () => void): void {
  useEffect(() => {
    window.addEventListener(RESULTS_CHANGED, onChange);
    return () => window.removeEventListener(RESULTS_CHANGED, onChange);
  }, [onChange]);
}
