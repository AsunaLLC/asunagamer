/**
 * Usage and health events for the dashboard: adoption, traffic and errors.
 *
 * Anonymous by design: no user id, device id or cookie, and nothing a player
 * typed. Each event says what happened (a visit, a puzzle loaded, started or
 * finished, an error) with a few numbers. Players who ask browsers not to be
 * tracked (Global Privacy Control, Do Not Track) send nothing.
 *
 * Events are batched and posted to the `log_events` database function
 * (supabase/migrations/20261220000000_events.sql and event-limits migration), which checks every field
 * again. Off unless NEXT_PUBLIC_EVENTS=on, never sent from localhost, and
 * always best effort: a failure here must never touch play.
 *
 * Only the host sends events. Games never learn about them; the host reports
 * on their behalf from messages it has already validated.
 */
import { EVENTS_ENABLED, IS_STAGING, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";

export type EventName =
  | "visit"
  | "puzzle_load"
  | "puzzle_start"
  | "puzzle_finish"
  | "day_complete"
  | "share"
  | "sign_in_start"
  | "sign_in"
  | "checkout_start"
  | "error";

export type EventPage = "landing" | "play" | "spin" | "games" | "auth" | "other";
export type ErrorKind = "game" | "manifest" | "script" | "promise" | "save" | "sync" | "checkout" | "sign_in";

/** The keys `event_props()` in the database accepts. Keep the two in step. */
export interface EventProps {
  outcome?: "won" | "lost";
  perfect?: boolean;
  score?: number;
  tries?: number;
  maxTries?: number;
  /** puzzle_load: ms from the frame starting to the game being ready. */
  ms?: number;
  /** visit: this device has finished a daily puzzle before. */
  returning?: boolean;
  streak?: number;
  /** visit: days this device has finished all puzzles of. */
  days?: number;
  /** visit: opened from the home screen. */
  standalone?: boolean;
  /** visit: the referring site's host name, never its path. */
  referrer?: string;
  provider?: "google" | "apple" | "email";
  kind?: ErrorKind;
  message?: string;
}

/** Which puzzle an event is about. */
export interface PuzzleContext {
  mode: "daily" | "spin";
  gameId: string;
  puzzleId: string;
  puzzleNumber?: number;
  slot?: number;
}

export interface AppEvent extends Partial<PuzzleContext> {
  name: EventName;
  page?: EventPage;
  props?: EventProps;
}

type Env = "production" | "staging";
export interface WireEvent extends AppEvent {
  env: Env;
}

/** The most events one post carries (the database takes 25). */
export const MAX_BATCH = 25;
/** The most events one page load sends: a runaway loop can't flood the table. */
export const MAX_PER_PAGE = 200;
/** The most errors one page load sends. */
export const MAX_ERRORS_PER_PAGE = 10;
const MESSAGE_LENGTH = 200;
const FLUSH_DELAY_MS = 5000;

/** The player asked not to be tracked. */
export function optedOut(nav: { doNotTrack?: string | null; globalPrivacyControl?: boolean } | undefined): boolean {
  return !!nav && (nav.globalPrivacyControl === true || nav.doNotTrack === "1" || nav.doNotTrack === "yes");
}

/** Local builds and tests never send. */
export function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "[::1]" || hostname === "::1" || /^127\./.test(hostname) || hostname.endsWith(".local");
}

/** Which page a path is, after the base path. */
export function pageOf(pathname: string, basePath: string): EventPage {
  const base = basePath.replace(/\/$/, "");
  const path = base && pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
  const first = path.split("/").find((part) => part !== "") ?? "";
  if (first === "") return "landing";
  if (first === "play" || first === "spin" || first === "games" || first === "auth") return first;
  return "other";
}

/** The referring site's host, when it is another site. Never the path or query. */
export function referrerHost(referrer: string, ownHost: string): string | undefined {
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    return host && host !== ownHost.toLowerCase() && /^[a-z0-9.-]{1,100}$/.test(host) ? host : undefined;
  } catch {
    return undefined;
  }
}

/** A whole number in range, or nothing. */
function int(value: number | undefined, min: number, max: number): number | undefined {
  if (value === undefined || !Number.isFinite(value)) return undefined;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** The event as the database accepts it: known keys only, numbers whole and in range, text short. */
export function toWire(event: AppEvent, env: Env): WireEvent {
  const p = event.props ?? {};
  const props: EventProps = {
    outcome: p.outcome,
    perfect: p.perfect,
    score: int(p.score, 0, 100),
    tries: int(p.tries, 0, 1000),
    maxTries: int(p.maxTries, 1, 1000),
    ms: int(p.ms, 0, 600000),
    returning: p.returning,
    streak: int(p.streak, 0, 100000),
    days: int(p.days, 0, 100000),
    standalone: p.standalone,
    referrer: p.referrer,
    provider: p.provider,
    kind: p.kind,
    message: p.message?.slice(0, MESSAGE_LENGTH),
  };
  const out: WireEvent = { env, name: event.name, props: dropUndefined(props) };
  if (event.page) out.page = event.page;
  if (event.mode) out.mode = event.mode;
  if (event.gameId) out.gameId = event.gameId;
  if (event.puzzleId) out.puzzleId = event.puzzleId;
  if (event.puzzleNumber !== undefined) out.puzzleNumber = event.puzzleNumber;
  if (event.slot !== undefined) out.slot = event.slot;
  return out;
}

function dropUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

export interface QueueOptions {
  send(batch: WireEvent[]): void;
  env: Env;
  /** Schedules a flush; returns a cancel function. */
  later(run: () => void, ms: number): () => void;
}

/** Collects events and sends them in batches: after a short wait, when full, or when asked. */
export function createEventQueue({ send, env, later }: QueueOptions) {
  let queue: WireEvent[] = [];
  let sent = 0;
  let errors = 0;
  let cancel: (() => void) | null = null;

  const flush = () => {
    cancel?.();
    cancel = null;
    while (queue.length) send(queue.splice(0, MAX_BATCH));
  };

  return {
    track(event: AppEvent) {
      if (sent >= MAX_PER_PAGE) return;
      if (event.name === "error" && ++errors > MAX_ERRORS_PER_PAGE) return;
      sent++;
      queue.push(toWire(event, env));
      if (queue.length >= MAX_BATCH) flush();
      else cancel ??= later(flush, FLUSH_DELAY_MS);
    },
    flush,
    /** For tests. */
    pending: () => queue.length,
  };
}

type Queue = ReturnType<typeof createEventQueue>;
let queue: Queue | null | undefined;

function postBatch(batch: WireEvent[]): void {
  // keepalive lets a batch finish while the page is closing or navigating away.
  void fetch(`${SUPABASE_URL.replace(/\/$/, "")}/rest/v1/rpc/log_events`, {
    method: "POST",
    keepalive: true,
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ events: batch }),
  }).catch(() => {});
}

/** The page's queue, or null when events are off here. Browser only. */
function getQueue(): Queue | null {
  if (queue !== undefined) return queue;
  if (typeof window === "undefined") return null;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  queue =
    EVENTS_ENABLED && !optedOut(nav) && !isLocalHost(window.location.hostname)
      ? createEventQueue({
          send: postBatch,
          env: IS_STAGING ? "staging" : "production",
          later: (run, ms) => {
            const id = setTimeout(run, ms);
            return () => clearTimeout(id);
          },
        })
      : null;
  return queue;
}

/** Record an event. Call from effects and handlers, never during render. Never throws. */
export function track(event: AppEvent): void {
  try {
    getQueue()?.track(event);
  } catch {
    // Events are best effort.
  }
}

/** Record an error, with what was happening. */
export function trackError(kind: ErrorKind, message: string, context: Partial<AppEvent> = {}): void {
  track({ ...context, name: "error", props: { kind, message } });
}

/** Send what is queued now, before the page navigates away. */
export function flushEvents(): void {
  try {
    getQueue()?.flush();
  } catch {
    // Events are best effort.
  }
}

/** Uncaught errors and rejections, and flushing as the page hides. Returns an uninstall function. */
export function installEvents(): () => void {
  if (!getQueue()) return () => {};
  const onError = (e: ErrorEvent) => trackError("script", e.message || "Script error");
  const onRejection = (e: PromiseRejectionEvent) => {
    const reason: unknown = e.reason;
    trackError("promise", reason instanceof Error ? reason.message : String(reason));
  };
  const onHide = () => {
    if (document.visibilityState === "hidden") flushEvents();
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  window.addEventListener("pagehide", flushEvents);
  document.addEventListener("visibilitychange", onHide);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    window.removeEventListener("pagehide", flushEvents);
    document.removeEventListener("visibilitychange", onHide);
  };
}
