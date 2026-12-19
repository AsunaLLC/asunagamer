/**
 * Keeps the focused text field, and the button that goes with it, above a
 * phone's on-screen keyboard: the host's own fields (profile name, email
 * sign-in, feedback note) and the field a game reports from inside its frame.
 *
 * It scrolls when the keyboard opens or changes size, or a field gains focus
 * while it is open; never because the page scrolled, and never while the
 * player is scrolling (it waits until they stop). While the keyboard is open
 * the page gets room below its end (`--pp-keyboard-inset`), so a field near
 * the bottom can still scroll above it.
 */
import { type FieldSpans, fieldContextSpans, isTextField, KEYBOARD_MARGIN, keyboardInset, revealDelta, type Span, spanToReveal } from "@purrhaps/sdk/keyboard";
import { screenEdges } from "./screen";
import { scrollPageTo, whenPlayerStops } from "./scrollGuard";

/** A reveal waiting for the player to stop scrolling gives up after this long, in ms. */
const PENDING_MS = 2000;

/** The focused field each game frame reported, in that game's document px. */
const frames = new Map<HTMLIFrameElement, FieldSpans>();
let onFrameField: ((frame: HTMLIFrameElement) => void) | null = null;

/** A game reported its focused field (or that none has focus). */
export function setFrameField(frame: HTMLIFrameElement, spans: FieldSpans | null): void {
  if (spans) frames.set(frame, spans);
  else frames.delete(frame);
  onFrameField?.(frame);
}

export function forgetFrame(frame: HTMLIFrameElement): void {
  frames.delete(frame);
}

const shift = (span: Span, by: number): Span => ({ top: span.top + by, bottom: span.bottom + by });

/** The focused text field and its buttons, in client px: the host's own, or the one in the focused game frame. */
function focusedField(): FieldSpans | null {
  const el = document.activeElement;
  if (el instanceof HTMLIFrameElement) {
    const spans = frames.get(el);
    if (!spans) return null;
    const top = el.getBoundingClientRect().top;
    return {
      field: shift(spans.field, top),
      ...(spans.group ? { group: shift(spans.group, top) } : {}),
      ...(spans.context ? { context: shift(spans.context, top) } : {}),
    };
  }
  return isTextField(el) ? fieldContextSpans(el) : null;
}

/** Start keeping focused fields above the keyboard. Returns a stop. */
export function avoidKeyboard(): () => void {
  const root = document.documentElement;
  let inset = 0;
  let cancel: (() => void) | null = null;
  let since = 0;

  const reveal = () => {
    cancel = null;
    if (performance.now() - since > PENDING_MS) return;
    const spans = focusedField();
    if (!spans || inset === 0) return;
    const edges = screenEdges();
    const start = edges.top + KEYBOARD_MARGIN;
    const end = edges.bottom - KEYBOARD_MARGIN;
    const span = spanToReveal(spans, end - start);
    const by = revealDelta(span.top, span.bottom, start, end);
    if (by !== 0) scrollPageTo(window.scrollY + by);
  };
  const request = () => {
    if (inset === 0) return;
    since = performance.now();
    cancel ??= whenPlayerStops(() => requestAnimationFrame(reveal));
  };

  const measure = () => {
    const next = keyboardInset(window);
    if (next === inset) return;
    inset = next;
    if (inset > 0) root.style.setProperty("--pp-keyboard-inset", `${inset}px`);
    else root.style.removeProperty("--pp-keyboard-inset");
    request();
  };
  const onFocus = (e: FocusEvent) => {
    if (e.target instanceof HTMLIFrameElement || isTextField(e.target as Element)) request();
  };
  onFrameField = (frame) => {
    if (document.activeElement === frame) request();
  };

  const view = window.visualViewport;
  view?.addEventListener("resize", measure);
  window.addEventListener("resize", measure);
  document.addEventListener("focusin", onFocus);
  measure();
  return () => {
    cancel?.();
    onFrameField = null;
    view?.removeEventListener("resize", measure);
    window.removeEventListener("resize", measure);
    document.removeEventListener("focusin", onFocus);
    root.style.removeProperty("--pp-keyboard-inset");
  };
}
