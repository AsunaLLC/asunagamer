import "@purrhaps/play/style.css";
import "@purrhaps/game-kit/verdict.css";
import "./style.css";
import { DRAG_THRESHOLD, edgeScroll, el, verdictList, verdictRow } from "@purrhaps/game-kit";
import { start } from "@purrhaps/play";
import { seededShuffle } from "@purrhaps/play/shuffle";
import { pageView, playSound, revealInPage, scrollPage } from "@purrhaps/sdk/game";
import { EVENTS, parsePuzzle, truths } from "./content";
import { INTRO } from "./demo";
import {
  allPlaced,
  check,
  CHECKS,
  checksLeft,
  isFinished,
  markOf,
  marks,
  monthsOff,
  movePin,
  resultOf,
  restoreState,
  type State,
} from "./logic";
import { cardView, chartView, LETTERS, MARK_WORD, markKey, monthAt, monthLabel, pinText, VERDICT, xOf, zoomView, zoomWindow } from "./view";

/** A press within this many px of a pin grabs that pin. */
const GRAB_PX = 16;

start(CHECKS, parsePuzzle, (puzzle, saved, client, { introButton, seed }) => {
  let state: State = restoreState(saved, puzzle);
  const n = puzzle.values.length;
  const T = truths(puzzle);
  /** Display order: the card in slot k is event order[k]. */
  const order = seededShuffle([...Array(EVENTS).keys()], seed);
  const letters: string[] = [];
  order.forEach((ev, k) => (letters[ev] = LETTERS[k]!));

  let selected: number | null = null;
  let zoomCentre = 0;
  let preview: number | null = null;
  let confirming = false;
  let completed = false;

  const main = document.querySelector("main")!;
  const status = el("p", "status");
  status.setAttribute("aria-live", "polite");
  // Screen-reader only: check results and keyboard pin moves, plus how the keys work.
  const announcer = el("p", "pc-sr");
  announcer.setAttribute("role", "status");
  const keysHelp = el("p", "pc-sr", "Pick an event, then press Left or Right arrow, or a month button, to put its pin in the middle of the chart, then again to move it a month; Shift moves a year, Home and End jump to the ends.");
  keysHelp.id = "pc-keys-help";
  document.body.append(announcer, keysHelp);
  const announce = (text: string) => {
    announcer.textContent = "";
    announcer.textContent = text;
  };
  const top = el("div", "top");
  if (introButton) top.append(introButton);
  top.append(status);
  const tray = el("div", "tray");
  tray.setAttribute("role", "group");
  tray.setAttribute("aria-label", "Events to place");
  const chartBox = el("div", "chart-box");
  const earlier = el("button", "nudge", "\u2039");
  const later = el("button", "nudge", "\u203a");
  earlier.type = later.type = "button";
  earlier.setAttribute("aria-label", "One month earlier");
  later.setAttribute("aria-label", "One month later");
  const zoomBox = el("div", "zoom-box");
  const zoomRow = el("div", "zoom");
  zoomRow.append(earlier, zoomBox, later);
  const key = markKey();
  const checkButton = el("button", "primary check", "Check");
  checkButton.type = "button";
  const play = el("section", "play");
  play.append(tray, key, chartBox, zoomRow, checkButton);
  const review = el("section", "review");
  main.append(top, play, review);

  const lastMarks = () => (state.checks.length ? marks(state.checks.at(-1)!, puzzle) : null);
  const placedPin = (ev: number | null) => (ev === null ? null : state.pins[ev] ?? null);

  function statusText() {
    if (isFinished(state)) return "Final check done";
    const left = state.pins.filter((p) => p === null).length;
    if (selected !== null && state.pins[selected] === null) return `Tap the chart where ${letters[selected]} happened`;
    if (left) return `Drag the events onto the chart (${left} left)`;
    if (confirming) return "Lock in these pins?";
    return checksLeft(state) === CHECKS ? "2 checks left" : "1 check left: the final one";
  }

  function renderTray() {
    const mk = lastMarks();
    tray.replaceChildren(
      ...order.map((ev) => {
        const card = cardView(letters[ev]!, puzzle.events[ev]!.label, {
          placed: state.pins[ev] !== null,
          selected: selected === ev,
          mark: mk?.[ev] ?? null,
        });
        card.dataset.ev = String(ev);
        card.setAttribute("aria-describedby", keysHelp.id);
        return card;
      }),
    );
  }

  function renderChart() {
    chartBox.replaceChildren(chartView(puzzle, { pins: state.pins, letters, selected, preview, marks: lastMarks() }));
  }

  function renderZoom() {
    const pin = placedPin(selected);
    zoomBox.replaceChildren(zoomView(puzzle, pin, selected === null ? "" : letters[selected]!, zoomCentre));
    // A picked card still in the tray: either button puts it in the middle of the chart.
    const placing = selected !== null && pin === null;
    earlier.disabled = !placing && (pin === null || pin <= 0);
    later.disabled = !placing && (pin === null || pin >= n - 1);
  }

  function renderControls() {
    status.textContent = statusText();
    key.hidden = state.checks.length === 0;
    const final = state.checks.length === CHECKS - 1;
    checkButton.textContent = confirming ? "Tap again to lock in" : final ? "Final check" : "Check";
    checkButton.disabled = !allPlaced(state.pins);
  }

  function renderReview() {
    const final = state.checks.at(-1)!;
    const list = verdictList("Your pins and the real dates");
    for (const ev of order) {
      const m = monthsOff(final[ev]!, T[ev]!);
      list.append(
        verdictRow({
          verdict: VERDICT[markOf(m)],
          title: `${letters[ev]} \u00b7 ${puzzle.events[ev]!.label}`,
          word: m === 0 ? "Same month" : `${m} ${m === 1 ? "month" : "months"} off`,
          pick: monthLabel(puzzle, final[ev]!),
          answer: monthLabel(puzzle, T[ev]!),
          note: `Date: Wikipedia, \u201c${puzzle.events[ev]!.wiki}\u201d`,
        }),
      );
    }
    const title = el("h2", "review-title", "Where they really happened");
    title.tabIndex = -1;
    review.replaceChildren(
      title,
      chartView(puzzle, { pins: final, letters, answers: T }),
      list,
      el("p", "source", `Chart: ${puzzle.source}. Dates from Wikipedia.`),
    );
  }

  function render() {
    const done = isFinished(state);
    play.hidden = done;
    review.hidden = !done;
    if (done) {
      selected = null;
      renderReview();
    } else {
      renderTray();
      renderChart();
      renderZoom();
    }
    renderControls();
  }

  function save() {
    client.saveState(structuredClone(state));
  }

  function select(ev: number | null) {
    selected = ev;
    const pin = placedPin(ev);
    if (pin !== null) zoomCentre = pin;
  }

  function setPin(ev: number, month: number) {
    state = movePin(state, ev, month, puzzle);
    confirming = false;
  }

  function finishIfDone() {
    const result = resultOf(state, puzzle, order);
    if (!result || completed) return;
    completed = true;
    client.complete(result);
  }

  // --- Dragging on the chart or the zoom strip: grab the nearest pin, or move the selected one.

  interface ScrubDrag {
    pointerId: number;
    ev: number;
    startX: number;
    startY: number;
    from: number;
    to: number;
    moved: boolean;
    grabbed: boolean;
    was: number | null;
    zoom: boolean;
  }
  let scrub: ScrubDrag | null = null;

  /** The drawing area inside a surface's border: the line and the pins are laid out in it. */
  function inner(surface: Element): DOMRect {
    const r = surface.getBoundingClientRect();
    return new DOMRect(r.left + surface.clientLeft, r.top + surface.clientTop, surface.clientWidth, surface.clientHeight);
  }

  function surfaceBox(zoom: boolean) {
    const surface = zoom ? zoomBox.querySelector<HTMLElement>("[data-zoom]") : chartBox.querySelector<HTMLElement>("[data-plot]");
    return surface ? inner(surface) : null;
  }

  function onScrubDown(e: PointerEvent, zoom: boolean) {
    if (isFinished(state) || (e.pointerType === "mouse" && e.button !== 0)) return;
    const surface = (e.target as Element).closest(zoom ? "[data-zoom]" : "[data-plot]");
    if (!surface || (zoom && surface.classList.contains("empty"))) return;
    const box = inner(surface);
    const from = zoom ? Number((surface as HTMLElement).dataset.from) : 0;
    const to = zoom ? Number((surface as HTMLElement).dataset.to) : n - 1;
    let ev: number | null = null;
    let grabbed = false;
    // A picked card still in the tray goes where the chart is tapped, even next to another pin.
    const placing = selected !== null && state.pins[selected] === null;
    if (!zoom && !placing) {
      let best = GRAB_PX;
      state.pins.forEach((p, i) => {
        if (p === null) return;
        const d = Math.abs(box.left + (xOf(p, n) / 100) * box.width - e.clientX);
        if (d <= best) [best, ev, grabbed] = [d, i, true];
      });
    }
    ev ??= selected;
    if (ev === null) return;
    scrub = { pointerId: e.pointerId, ev, startX: e.clientX, startY: e.clientY, from, to, moved: false, grabbed, was: state.pins[ev] ?? null, zoom };
    (zoom ? zoomBox : chartBox).setPointerCapture?.(e.pointerId);
  }

  function onScrubMove(e: PointerEvent) {
    const d = scrub;
    if (!d || e.pointerId !== d.pointerId) return;
    if (!d.moved) {
      if (Math.abs(e.clientX - d.startX) < DRAG_THRESHOLD) return;
      d.moved = true;
      selected = d.ev;
      playSound("grab");
    }
    e.preventDefault();
    const box = surfaceBox(d.zoom);
    if (!box) return;
    setPin(d.ev, monthAt(e.clientX, box, d.from, d.to));
    renderChart();
    if (d.zoom) {
      const line = zoomBox.querySelector<HTMLElement>(".pin-line");
      const pin = state.pins[d.ev]!;
      if (line) line.style.left = `${(100 * (pin - d.from)) / (d.to - d.from)}%`;
    } else renderZoom();
  }

  function onScrubUp(e: PointerEvent, cancelled: boolean) {
    const d = scrub;
    if (!d || e.pointerId !== d.pointerId) return;
    scrub = null;
    if (cancelled) {
      if (d.moved && d.was !== null) setPin(d.ev, d.was);
    } else if (d.moved) {
      playSound("drop");
      save();
    } else if (d.grabbed && selected !== d.ev) {
      playSound("select");
      select(d.ev);
    } else {
      const box = surfaceBox(d.zoom);
      if (!box) return;
      select(d.ev);
      setPin(d.ev, monthAt(e.clientX, box, d.from, d.to));
      playSound("drop");
      save();
    }
    const pin = placedPin(d.ev);
    if (pin !== null) zoomCentre = pin;
    render();
  }

  for (const [box, zoom] of [[chartBox, false], [zoomBox, true]] as const) {
    box.addEventListener("pointerdown", (e) => onScrubDown(e, zoom));
    box.addEventListener("pointermove", onScrubMove);
    box.addEventListener("pointerup", (e) => onScrubUp(e, false));
    box.addEventListener("pointercancel", (e) => onScrubUp(e, true));
  }

  // --- Dragging a card from the tray onto the chart (or tapping it to pick it).

  interface CardDrag {
    pointerId: number;
    ev: number;
    source: HTMLElement;
    startX: number;
    startY: number;
    x: number;
    y: number;
    shift: number;
    ghost: HTMLElement | null;
  }
  let cardDrag: CardDrag | null = null;
  let frame = 0;
  let swallowClick = false;

  const pointerY = (d: CardDrag) => d.y + pageView().shift - d.shift;

  function overChart(d: CardDrag): number | null {
    const box = surfaceBox(false);
    const y = pointerY(d);
    if (!box || d.x < box.left - 8 || d.x > box.right + 8 || y < box.top - 40 || y > box.bottom + 16) return null;
    return monthAt(d.x, box, 0, n - 1);
  }

  function moveGhost(d: CardDrag) {
    if (!d.ghost) return;
    d.ghost.style.transform = `translate(${d.x - d.startX}px, ${pointerY(d) - d.startY}px)`;
    const m = overChart(d);
    if (m !== preview) {
      preview = m;
      renderChart();
    }
  }

  function scrollLoop() {
    const d = cardDrag;
    if (!d?.ghost) return;
    const view = pageView();
    const dy = edgeScroll(pointerY(d) - view.top, view.height);
    if (dy) scrollPage(dy);
    moveGhost(d);
    frame = requestAnimationFrame(scrollLoop);
  }

  tray.addEventListener("pointerdown", (e) => {
    swallowClick = false;
    if (isFinished(state) || (e.pointerType === "mouse" && e.button !== 0)) return;
    const source = (e.target as Element).closest<HTMLElement>("[data-ev]");
    if (!source) return;
    cardDrag = { pointerId: e.pointerId, ev: Number(source.dataset.ev), source, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, shift: pageView().shift, ghost: null };
    tray.setPointerCapture?.(e.pointerId);
  });
  tray.addEventListener("pointermove", (e) => {
    const d = cardDrag;
    if (!d || e.pointerId !== d.pointerId) return;
    d.x = e.clientX;
    d.y = e.clientY;
    d.shift = pageView().shift;
    if (!d.ghost) {
      if (Math.hypot(d.x - d.startX, d.y - d.startY) < DRAG_THRESHOLD) return;
      const box = d.source.getBoundingClientRect();
      const ghost = d.source.cloneNode(true) as HTMLElement;
      ghost.removeAttribute("data-ev");
      ghost.setAttribute("aria-hidden", "true");
      ghost.classList.add("ghost");
      Object.assign(ghost.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px` });
      document.body.append(ghost);
      d.ghost = ghost;
      d.source.classList.add("lifted");
      playSound("grab");
      frame = requestAnimationFrame(scrollLoop);
    }
    e.preventDefault();
    moveGhost(d);
  });
  function endCardDrag(e: PointerEvent, cancelled: boolean) {
    const d = cardDrag;
    if (!d || e.pointerId !== d.pointerId) return;
    cardDrag = null;
    cancelAnimationFrame(frame);
    if (!d.ghost) return; // a tap: the click handler takes it
    swallowClick = true;
    d.ghost.remove();
    const m = cancelled ? null : overChart(d);
    preview = null;
    if (m !== null) {
      setPin(d.ev, m);
      select(d.ev);
      playSound("drop");
      save();
    } else playSound("deselect");
    render();
  }
  tray.addEventListener("pointerup", (e) => endCardDrag(e, false));
  tray.addEventListener("pointercancel", (e) => endCardDrag(e, true));
  tray.addEventListener("click", (e) => {
    if (swallowClick) {
      swallowClick = false;
      return;
    }
    const card = (e.target as Element).closest<HTMLElement>("[data-ev]");
    if (!card || isFinished(state)) return;
    const ev = Number(card.dataset.ev);
    playSound(selected === ev ? "deselect" : "select");
    select(selected === ev ? null : ev);
    render();
    tray.querySelector<HTMLElement>(`[data-ev="${ev}"]`)?.focus({ preventScroll: true });
  });

  // --- Fine-tuning: buttons and arrow keys.

  /** Put event `ev`'s pin at month `to` without a pointer (month buttons, keys) and centre the zoom on it. */
  function placeAt(ev: number, to: number) {
    const was = placedPin(ev);
    setPin(ev, to);
    zoomCentre = state.pins[ev]!;
    playSound(was === null ? "drop" : "select");
    save();
    render();
  }

  function nudge(by: number) {
    if (selected === null) return;
    const pin = placedPin(selected);
    if (pin === null) {
      placeAt(selected, Math.floor((n - 1) / 2));
      return;
    }
    setPin(selected, pin + by);
    const now = state.pins[selected]!;
    const [from, to] = zoomWindow(zoomCentre, n);
    if (now < from + 3 || now > to - 3) zoomCentre = now;
    playSound("select");
    save();
    render();
  }
  function nudgeButton(by: number) {
    const ev = selected;
    nudge(by);
    if (ev !== null && state.pins[ev] !== null) announce(pinText(puzzle, letters[ev]!, state.pins[ev]!));
  }
  earlier.addEventListener("click", () => nudgeButton(-1));
  later.addEventListener("click", () => nudgeButton(1));
  const PIN_KEYS = ["ArrowLeft", "ArrowRight", "Home", "End"];
  document.addEventListener("keydown", (e) => {
    if (isFinished(state) || selected === null || !PIN_KEYS.includes(e.key)) return;
    const onCard = (e.target as Element).closest?.("[data-ev]");
    if (!onCard && e.target !== document.body) return;
    e.preventDefault();
    const ev = selected;
    const pin = placedPin(ev);
    if (e.key === "Home" || e.key === "End") {
      placeAt(ev, e.key === "Home" ? 0 : n - 1);
    } else if (pin === null) {
      // The keyboard way onto the chart: a picked card starts in the middle.
      nudge(0);
    } else {
      const step = e.shiftKey ? 12 : 1;
      nudge(e.key === "ArrowLeft" ? -step : step);
    }
    announce(pinText(puzzle, letters[ev]!, state.pins[ev]!));
    tray.querySelector<HTMLElement>(`[data-ev="${ev}"]`)?.focus({ preventScroll: true });
  });

  // --- Checking.

  checkButton.addEventListener("click", () => {
    if (!allPlaced(state.pins)) return;
    const final = state.checks.length === CHECKS - 1;
    if (final && !confirming) {
      confirming = true;
      playSound("select");
      renderControls();
      return;
    }
    const next = check(state);
    if (!next) return;
    state = next;
    confirming = false;
    selected = null;
    const mk = marks(state.checks.at(-1)!, puzzle);
    playSound(mk.every((m) => m === "right") ? "correct" : mk.some((m) => m !== "off") ? "close" : "wrong");
    save();
    client.reportGuess(state.checks.length, { livesLeft: null });
    render();
    const counts = (["right", "close", "off"] as const).map((m) => `${mk.filter((x) => x === m).length} ${MARK_WORD[m].toLowerCase()}`).join(", ");
    const left = checksLeft(state);
    announce(isFinished(state)
      ? `Final check: ${counts}. The real dates are shown below.`
      : `Checked: ${counts}. ${left} ${left === 1 ? "check" : "checks"} left.`);
    if (isFinished(state)) {
      review.querySelector<HTMLElement>(".review-title")?.focus({ preventScroll: true });
      const box = review.getBoundingClientRect();
      revealInPage(box.top, box.top + 200);
      setTimeout(finishIfDone, 900);
    } else {
      const box = tray.getBoundingClientRect();
      revealInPage(box.top, box.bottom);
    }
  });

  render();
  if (isFinished(state)) finishIfDone();
}, { intro: INTRO });
