/**
 * Keeping a text field, and the button that goes with it, above a phone's
 * on-screen keyboard.
 *
 * Phones cover the bottom of the screen with the keyboard without resizing
 * the page (iOS Safari always, Android Chrome by default): only
 * `visualViewport` shrinks. Browsers scroll a focused field into view on their
 * own, but not reliably inside a sandboxed frame, not clear of bars over the
 * page, and never far enough to show its Submit button. So the host does it,
 * for its own fields and for the field a game reports (`field` messages): see
 * apps/web/src/lib/keyboard.ts. These helpers are shared by both sides.
 */

/** Space kept between a revealed field and the keyboard or a bar, in CSS px. */
export const KEYBOARD_MARGIN = 12;
/** Less than this much of the screen covered is browser chrome, not a keyboard. */
const MIN_KEYBOARD = 100;

/** A vertical stretch of a document, in CSS px. */
export interface Span {
  top: number;
  bottom: number;
}

/**
 * A focused text field; the field with its action button (Submit, Guess)
 * when it has one; and all that with the context the player answers from
 * (the clue, the question, the last guesses: anything marked
 * `data-keyboard-context`), when the game marks some.
 */
export interface FieldSpans {
  field: Span;
  group?: Span;
  context?: Span;
}

const NOT_TEXT = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);

/** An element that brings up the on-screen keyboard when focused. */
export function isTextField(el: Element | null | undefined): el is HTMLElement {
  if (!el || el.getAttribute("inputmode") === "none") return false;
  if (el.tagName === "INPUT") {
    const input = el as HTMLInputElement;
    return !NOT_TEXT.has(input.type) && !input.readOnly && !input.disabled;
  }
  if (el.tagName === "TEXTAREA") {
    const area = el as HTMLTextAreaElement;
    return !area.readOnly && !area.disabled;
  }
  return (el as HTMLElement).isContentEditable === true;
}

/**
 * How much of the screen the on-screen keyboard covers, in CSS px: 0 when it
 * is closed or the player has pinch-zoomed (then it is theirs to pan).
 */
export function keyboardInset(win: Window): number {
  const view = win.visualViewport;
  if (!view || Math.abs(view.scale - 1) > 0.01) return 0;
  // The page's screen: the larger of the window and the layout viewport, so a
  // browser that shrinks one of them for the keyboard still shows a gap.
  const screen = Math.max(win.innerHeight, win.document.documentElement.clientHeight);
  const covered = screen - view.height;
  return covered >= MIN_KEYBOARD ? Math.round(covered) : 0;
}

const ACTIONS = 'button, [role="button"], a[href], input[type="submit"], input[type="button"]';
/** How many ancestors up a field's group may be: the field's row or box, never the whole page. */
const GROUP_DEPTH = 3;
const FOLLOWING = 4; // Node.DOCUMENT_POSITION_FOLLOWING

/** The buttons after `field` inside `group` that are on screen. */
function followingActions(field: Element, group: Element): Element[] {
  return [...group.querySelectorAll(ACTIONS)].filter(
    (a) => (field.compareDocumentPosition(a) & FOLLOWING) !== 0 && a.getClientRects().length > 0,
  );
}

/**
 * The buttons that go with a field: its form's submit button, or the buttons
 * after it in its `[data-keyboard-group]`, its form, or the nearest small box
 * around it that has one (games can't use forms: the sandbox blocks submits).
 */
export function fieldActions(field: Element): Element[] {
  const marked = field.closest("form, [data-keyboard-group]");
  if (marked) {
    const actions = followingActions(field, marked);
    const submit = actions.filter((a) => a.matches('[type="submit"]'));
    return submit.length > 0 ? submit : actions;
  }
  let node = field.parentElement;
  for (let depth = 0; node && node.tagName !== "BODY" && depth < GROUP_DEPTH; depth++, node = node.parentElement) {
    const actions = followingActions(field, node);
    if (actions.length > 0) return actions;
  }
  return [];
}

/** Where a field and its buttons are, in client px. */
export function fieldSpans(field: Element): FieldSpans {
  const box = field.getBoundingClientRect();
  const spans: FieldSpans = { field: { top: box.top, bottom: box.bottom } };
  const actions = fieldActions(field);
  if (actions.length === 0) return spans;
  let { top, bottom } = spans.field;
  for (const action of actions) {
    const r = action.getBoundingClientRect();
    top = Math.min(top, r.top);
    bottom = Math.max(bottom, r.bottom);
  }
  spans.group = { top, bottom };
  return spans;
}

/** Where a field, its buttons and the context marked `data-keyboard-context` in its document are, in client px. */
export function fieldContextSpans(field: Element): FieldSpans {
  const spans = fieldSpans(field);
  const marked = [...field.ownerDocument.querySelectorAll("[data-keyboard-context]")].filter((el) => el.getClientRects().length > 0);
  if (marked.length === 0) return spans;
  let { top, bottom } = spans.group ?? spans.field;
  for (const el of marked) {
    const r = el.getBoundingClientRect();
    top = Math.min(top, r.top);
    bottom = Math.max(bottom, r.bottom);
  }
  spans.context = { top, bottom };
  return spans;
}

/**
 * The stretch to keep on screen, the most that fits in `room` px: the field
 * with its context and buttons, the field with its buttons, or the field.
 * When the context doesn't all fit, the field and buttons go to the bottom of
 * the room, so as much of the context above them shows as can.
 */
export function spanToReveal(spans: FieldSpans, room: number): Span {
  const fits = (s: Span) => s.bottom - s.top <= room;
  const { group, context } = spans;
  if (context && fits(context)) return context;
  const near = group && fits(group) ? group : spans.field;
  if (!context || !fits(near)) return near;
  return { top: Math.max(context.top, near.bottom - room), bottom: near.bottom };
}

/**
 * How far to scroll (positive is down) to bring `top`..`bottom` inside
 * `start`..`end` with as little movement as possible: its top, if it can't all fit.
 */
export function revealDelta(top: number, bottom: number, start: number, end: number): number {
  if (top < start || bottom - top > end - start) return top - start;
  if (bottom > end) return bottom - end;
  return 0;
}
