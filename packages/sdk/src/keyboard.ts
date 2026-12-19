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

/** A focused text field, and the field together with its action button (Submit, Guess) when it has one. */
export interface FieldSpans {
  field: Span;
  group?: Span;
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

/** The stretch to keep on screen: the field with its buttons if they fit in `room` px, else the field. */
export function spanToReveal(spans: FieldSpans, room: number): Span {
  const { group } = spans;
  return group && group.bottom - group.top <= room ? group : spans.field;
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
