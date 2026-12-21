/**
 * The how-to-play screen every game shows before a fresh puzzle.
 *
 * Its centrepiece is a short "video": a scripted walkthrough drawn with the
 * game's own pieces, played like a clip (play/pause, scrubbable chapters,
 * replay). Games can't load remote media and a recorded clip would bloat the
 * single-file bundle and drift from the real UI, so the demo is rendered live.
 */
import { refitPage, revealInPage, silenceSounds } from "@purrhaps/sdk/game";
import { CHARACTER, mascotSvg, pickLine } from "@purrhaps/theme";
import { el, onTap } from "./dom";

export interface DemoStep {
  /** One sentence shown under the demo while this step plays. */
  caption: string;
  /** Draw this moment of the demo into `stage`. Called each time the step is shown. */
  render(stage: HTMLElement): void;
  /** How long the step stays on screen when playing, in ms. Default 3000. */
  duration?: number;
}

export interface IntroOptions {
  title: string;
  tagline: string;
  /** Short rules, one idea each. */
  rules: string[];
  demo: DemoStep[];
  startLabel?: string;
  /** When given, Mewtex dares the player with that day's line. */
  puzzleNumber?: number;
}

const DEFAULT_STEP_MS = 3000;

const PLAY_SVG =
  '<svg class="kit-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true" focusable="false"><path d="M4 2.5 L13.5 8 L4 13.5 Z"/></svg>';
const PAUSE_SVG =
  '<svg class="kit-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true" focusable="false"><rect x="3.5" y="2.5" width="3.5" height="11" rx="1"/><rect x="9" y="2.5" width="3.5" height="11" rx="1"/></svg>';
const REPLAY_SVG =
  '<svg class="kit-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M13 8a5 5 0 1 1-1.46-3.54"/><path d="M13 2.5v3h-3"/></svg>';
const chevron = (d: string) =>
  `<svg class="kit-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
const PREV_SVG = chevron("M10 3 L5 8 L10 13");
const NEXT_SVG = chevron("M6 3 L11 8 L6 13");

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/**
 * Show the intro over the game. Resolves when the player presses start.
 * `startLabel` defaults to "Start"; pass "Back to the game" when reopening.
 */
export function showIntro(opts: IntroOptions): Promise<void> {
  return new Promise((resolve) => {
    // The demo plays itself: it never makes the game's sounds.
    const unsilence = silenceSounds();
    const overlay = el("section", "kit-intro");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "kit-intro-title");

    const card = overlay.appendChild(el("div", "kit-intro-card"));
    const head = card.appendChild(el("header", "kit-intro-head"));
    const cat = head.appendChild(el("span", "kit-intro-cat"));
    cat.innerHTML = mascotSvg("smug"); // static SVG from the theme
    const titles = head.appendChild(el("div"));
    const h = titles.appendChild(el("h1", "kit-intro-title", `How to play ${opts.title}`));
    h.id = "kit-intro-title";
    titles.appendChild(el("p", "kit-intro-tagline", opts.tagline));
    if (opts.puzzleNumber !== undefined) {
      const bubble = card.appendChild(el("p", "kit-intro-dare"));
      bubble.appendChild(el("b", "", `${CHARACTER.name}: `));
      bubble.appendChild(document.createTextNode(pickLine("dare", opts.puzzleNumber)));
    }

    const player = card.appendChild(createPlayer(opts.demo));

    const start = card.appendChild(
      onTap(opts.startLabel ?? "Start", "kit-btn primary kit-intro-start", () => {
        player.dispatchEvent(new Event("kit:stop"));
        overlay.remove();
        for (const el of hidden) el.inert = false;
        unsilence();
        // The intro made the page taller: fit the game again, and go back to the top of it.
        refitPage();
        revealInPage(0, 0, window, 0);
        document.removeEventListener("keydown", onKey, true);
        resolve();
      }),
    );

    // The written rules come after Start, so Start sits right under the demo on a phone's first screen.
    const list = card.appendChild(el("ol", "kit-intro-rules"));
    for (const rule of opts.rules) list.appendChild(el("li", "", rule));

    // Keep keyboard input (e.g. a game's typing handler) away from the game underneath.
    // Keys aimed at the intro's own controls (the step slider, the buttons) reach
    // them first; the overlay then stops them before the game's listeners.
    const onKey = (e: KeyboardEvent) => {
      // Escape leaves the how-to-play like Start does: it is a dialog, and Start is its only way out.
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        start.click();
        return;
      }
      if (e.target instanceof Node && overlay.contains(e.target)) return;
      if (e.key === "Enter" && document.activeElement === document.body) start.click();
      e.stopPropagation();
    };
    document.addEventListener("keydown", onKey, true);
    overlay.addEventListener("keydown", (e) => e.stopPropagation());

    // A modal dialog: the game underneath can't be reached with Tab or a screen reader until it closes.
    // Only what wasn't inert already, so closing gives back exactly what opening took.
    const hidden = [...document.body.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.inert);
    for (const el of hidden) el.inert = true;
    document.body.appendChild(overlay);
    start.focus({ preventScroll: true });
    // The page may be scrolled down a long game: bring the intro's top on screen.
    revealInPage(overlay.getBoundingClientRect().top, undefined, window, 0);
  });
}

/** A small "How to play" button that reopens the intro. */
export function introButton(opts: IntroOptions): HTMLButtonElement {
  const button = onTap("", "kit-chip kit-intro-chip", () => {
    void showIntro({ ...opts, startLabel: "Back to the game" }).then(() => {
      button.focus({ preventScroll: true });
      const box = button.getBoundingClientRect();
      revealInPage(box.top, box.bottom);
    });
  });
  const icon = el("span", "kit-chip-icon");
  icon.setAttribute("aria-hidden", "true");
  icon.innerHTML = PLAY_SVG;
  button.append(icon, el("span", "", "How to play"));
  return button;
}

function createPlayer(steps: DemoStep[]): HTMLElement {
  const root = el("figure", "kit-player");
  root.setAttribute("aria-label", "Demo");
  const screen = root.appendChild(el("div", "kit-player-screen"));
  const stage = screen.appendChild(el("div", "kit-player-stage"));
  stage.setAttribute("aria-hidden", "true"); // the caption carries the meaning
  stage.inert = true; // pictures of controls, not controls: no focus, no taps
  const caption = root.appendChild(el("figcaption", "kit-player-caption"));
  caption.setAttribute("aria-live", "polite");

  const bar = root.appendChild(el("div", "kit-player-bar"));
  const toggle = bar.appendChild(onTap("", "kit-player-toggle", () => (playing ? pause() : play())));
  // Step buttons either side of the slider: a jump, the same as tapping the slider there.
  const stepButton = (label: string, svg: string, by: number) => {
    const button = onTap("", "kit-player-step", () => jump(index + by));
    button.innerHTML = svg;
    button.setAttribute("aria-label", label);
    return button;
  };
  const prev = bar.appendChild(stepButton("Previous step", PREV_SVG, -1));
  // A single slider, not one tiny button per step: on a phone each step would be ~28px wide.
  const chapters = bar.appendChild(el("div", "kit-player-chapters"));
  chapters.tabIndex = 0;
  chapters.setAttribute("role", "slider");
  chapters.setAttribute("aria-label", "Demo step");
  chapters.setAttribute("aria-valuemin", "1");
  chapters.setAttribute("aria-valuemax", String(steps.length));
  const segments = steps.map(() => {
    const seg = chapters.appendChild(el("span", "kit-player-seg"));
    seg.appendChild(el("span", "kit-player-fill"));
    return seg;
  });
  const next = bar.appendChild(stepButton("Next step", NEXT_SVG, 1));
  const jump = (i: number) => {
    const to = Math.max(0, Math.min(steps.length - 1, i));
    if (to === index) return;
    show(to);
    if (playing) schedule();
  };
  const stepAt = (x: number) => {
    const box = chapters.getBoundingClientRect();
    return Math.floor(((x - box.left) / Math.max(1, box.width)) * steps.length);
  };
  chapters.addEventListener("pointerdown", (event) => {
    jump(stepAt(event.clientX));
    chapters.setPointerCapture?.(event.pointerId);
  });
  chapters.addEventListener("pointermove", (event) => {
    if (chapters.hasPointerCapture?.(event.pointerId)) jump(stepAt(event.clientX));
  });
  chapters.addEventListener("keydown", (event) => {
    const keys: Record<string, number> = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: steps.length - 1 };
    const to = keys[event.key];
    if (to === undefined) return;
    event.preventDefault();
    jump(to);
  });

  let index = 0;
  let playing = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function show(i: number) {
    index = i;
    const step = steps[i];
    if (!step) return;
    stage.replaceChildren();
    step.render(stage);
    caption.textContent = step.caption;
    chapters.setAttribute("aria-valuenow", String(i + 1));
    chapters.setAttribute("aria-valuetext", `Step ${i + 1} of ${steps.length}: ${step.caption}`);
    segments.forEach((seg, j) => {
      seg.classList.toggle("done", j < i);
      seg.classList.toggle("current", j === i);
      seg.style.setProperty("--kit-step-ms", `${step.duration ?? DEFAULT_STEP_MS}ms`);
    });
    // A disabled button drops focus to the page, where Enter would start the game: hand it across first.
    if (i === 0 && document.activeElement === prev) next.focus({ preventScroll: true });
    if (i === steps.length - 1 && document.activeElement === next) prev.focus({ preventScroll: true });
    prev.disabled = i === 0;
    next.disabled = i === steps.length - 1;
  }

  function schedule() {
    clearTimeout(timer);
    const step = steps[index];
    // Restart the progress animation of the current chapter.
    const seg = segments[index];
    seg?.classList.remove("current");
    void seg?.offsetWidth;
    seg?.classList.add("current");
    timer = setTimeout(() => {
      if (index + 1 < steps.length) {
        show(index + 1);
        schedule();
      } else {
        pause(true);
      }
    }, step?.duration ?? DEFAULT_STEP_MS);
  }

  function play() {
    if (index >= steps.length - 1 && !playing && root.classList.contains("ended")) show(0);
    playing = true;
    root.classList.add("playing");
    root.classList.remove("ended");
    toggle.innerHTML = PAUSE_SVG;
    toggle.setAttribute("aria-label", "Pause demo");
    schedule();
  }

  function pause(ended = false) {
    playing = false;
    clearTimeout(timer);
    root.classList.remove("playing");
    root.classList.toggle("ended", ended);
    if (ended) segments.forEach((seg) => seg.classList.add("done"));
    toggle.innerHTML = ended ? REPLAY_SVG : PLAY_SVG;
    toggle.setAttribute("aria-label", ended ? "Replay demo" : "Play demo");
  }

  root.addEventListener("kit:stop", () => pause());

  show(0);
  if (reducedMotion()) pause();
  else play();
  return root;
}
