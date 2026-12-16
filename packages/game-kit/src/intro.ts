/**
 * The how-to-play screen every game shows before a fresh puzzle.
 *
 * Its centrepiece is a short "video": a scripted walkthrough drawn with the
 * game's own pieces, played like a clip (play/pause, scrubbable chapters,
 * replay). Games can't load remote media and a recorded clip would bloat the
 * single-file bundle and drift from the real UI, so the demo is rendered live.
 */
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

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/**
 * Show the intro over the game. Resolves when the player presses start.
 * `startLabel` defaults to "Start"; pass "Back to the game" when reopening.
 */
export function showIntro(opts: IntroOptions): Promise<void> {
  return new Promise((resolve) => {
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

    const list = card.appendChild(el("ol", "kit-intro-rules"));
    for (const rule of opts.rules) list.appendChild(el("li", "", rule));

    const start = card.appendChild(
      onTap(opts.startLabel ?? "Start", "kit-btn primary kit-intro-start", () => {
        player.dispatchEvent(new Event("kit:stop"));
        overlay.remove();
        document.removeEventListener("keydown", onKey, true);
        resolve();
      }),
    );

    // Keep keyboard input (e.g. a game's typing handler) away from the game underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && document.activeElement === document.body) start.click();
      e.stopPropagation();
    };
    document.addEventListener("keydown", onKey, true);

    document.body.appendChild(overlay);
    start.focus({ preventScroll: true });
  });
}

/** A small "How to play" button that reopens the intro. */
export function introButton(opts: IntroOptions): HTMLButtonElement {
  const button = onTap("▶ How to play", "kit-chip", () => {
    void showIntro({ ...opts, startLabel: "Back to the game" }).then(() => button.focus());
  });
  return button;
}

function createPlayer(steps: DemoStep[]): HTMLElement {
  const root = el("figure", "kit-player");
  root.setAttribute("aria-label", "Demo");
  const screen = root.appendChild(el("div", "kit-player-screen"));
  const stage = screen.appendChild(el("div", "kit-player-stage"));
  stage.setAttribute("aria-hidden", "true"); // the caption carries the meaning
  const caption = root.appendChild(el("figcaption", "kit-player-caption"));
  caption.setAttribute("aria-live", "polite");

  const bar = root.appendChild(el("div", "kit-player-bar"));
  const toggle = bar.appendChild(onTap("", "kit-player-toggle", () => (playing ? pause() : play())));
  const chapters = bar.appendChild(el("div", "kit-player-chapters"));
  const segments = steps.map((step, i) => {
    const seg = chapters.appendChild(onTap("", "kit-player-seg", () => {
      show(i);
      if (playing) schedule();
    }));
    seg.setAttribute("aria-label", `Step ${i + 1}: ${step.caption}`);
    seg.appendChild(el("span", "kit-player-fill"));
    return seg;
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
    segments.forEach((seg, j) => {
      seg.classList.toggle("done", j < i);
      seg.classList.toggle("current", j === i);
      seg.style.setProperty("--kit-step-ms", `${step.duration ?? DEFAULT_STEP_MS}ms`);
    });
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
    toggle.textContent = "❚❚";
    toggle.setAttribute("aria-label", "Pause demo");
    schedule();
  }

  function pause(ended = false) {
    playing = false;
    clearTimeout(timer);
    root.classList.remove("playing");
    root.classList.toggle("ended", ended);
    if (ended) segments.forEach((seg) => seg.classList.add("done"));
    toggle.textContent = ended ? "↻" : "▶";
    toggle.setAttribute("aria-label", ended ? "Replay demo" : "Play demo");
  }

  root.addEventListener("kit:stop", () => pause());

  show(0);
  if (reducedMotion()) pause();
  else play();
  return root;
}
