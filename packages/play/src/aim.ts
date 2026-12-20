import { playSound } from "@purrhaps/sdk/game";
import { element, lives } from "./game";
import type { Point, Shot } from "./motion";
import "./aim.css";

export function disc(ctx: CanvasRenderingContext2D, point: Point, radius: number, fill: string | CanvasGradient) {
  ctx.beginPath();
  ctx.arc(point.x, point.y, radius, 0, 2 * Math.PI);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function line(ctx: CanvasRenderingContext2D, from: Point, to: Point, color: string, width = 1.5) {
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

interface Controls {
  label: string;
  action: string;
  origin(): Point;
  initialAngle(): number;
  draw(ctx: CanvasRenderingContext2D, shot: Shot | null): void;
  play(shot: Shot): Array<(ctx: CanvasRenderingContext2D) => void>;
  status(): { title: string; hint: string; finished: boolean; limit: number; used: number };
  finish(): void;
  /** Optional "How to play" button shown in the header. */
  intro?: HTMLButtonElement | null;
  /** Optional finished-state results review renderer (shown on completion and reopen). */
  review?(container: HTMLElement): void;
}

export function aim(game: Controls) {
  const main = document.querySelector("main")!;
  main.className = "aim";
  const head = element("div", "", "aim-head");
  const title = element("strong", "");
  head.append(title);
  if (game.intro) head.append(game.intro);
  const hint = element("p", "");
  hint.setAttribute("role", "status");
  const review = element("section", "", "play-review");
  review.setAttribute("aria-label", "Results review");
  review.hidden = true;
  const canvas = element("canvas", game.label);
  canvas.width = 332 * 3;
  canvas.height = 512 * 3;
  canvas.setAttribute("aria-label", game.label);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(3, 3);
  ctx.translate(16, 16);
  const controls = element("div", "", "row");
  const left = element("button", "↶");
  const right = element("button", "↷");
  const fire = element("button", game.action, "primary");
  const slider = element("input", "");
  slider.type = "range";
  slider.min = "1";
  slider.max = "100";
  slider.value = "50";
  const power = element("label", "", "row");
  const value = element("strong", "");
  power.append("Power", slider, value);
  controls.append(left, fire, right);
  main.append(head, canvas, hint, review, power, controls);

  let angle = game.initialAngle();
  let moving = false;
  const shot = () => ({ angle, power: slider.valueAsNumber });
  function paint() {
    const { finished } = game.status();
    value.textContent = `${slider.value}%`;
    game.draw(ctx, finished ? null : shot());
  }
  function ready() {
    const status = game.status();
    title.replaceChildren(`${status.title}  `, lives(status.limit, status.used));
    hint.textContent = status.hint;
    controls.hidden = power.hidden = status.finished;
    moving = slider.disabled = left.disabled = right.disabled = fire.disabled = false;
    if (status.finished) {
      if (game.review) {
        review.replaceChildren();
        game.review(review);
        review.hidden = review.childNodes.length === 0;
      } else {
        review.hidden = true;
      }
      game.finish();
    } else {
      review.hidden = true;
      angle = game.initialAngle();
    }
    paint();
  }
  function point(e: PointerEvent) {
    if (moving || game.status().finished) return;
    const bounds = canvas.getBoundingClientRect();
    const x = (e.clientX - bounds.left) * 332 / bounds.width - 16 - game.origin().x;
    const y = (e.clientY - bounds.top) * 512 / bounds.height - 16 - game.origin().y;
    if (Math.hypot(x, y) > 4) angle = Math.atan2(y, x);
    paint();
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    point(e);
  };
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) point(e);
  };
  left.setAttribute("aria-label", "Aim counterclockwise");
  right.setAttribute("aria-label", "Aim clockwise");
  left.onclick = () => { angle -= Math.PI / 720; playSound("nudge"); paint(); };
  right.onclick = () => { angle += Math.PI / 720; playSound("nudge"); paint(); };
  // A tick every 5% of power, not on every pixel of the drag.
  let tickedAt = slider.valueAsNumber;
  slider.oninput = () => {
    if (Math.abs(slider.valueAsNumber - tickedAt) >= 5) {
      tickedAt = slider.valueAsNumber;
      playSound("nudge");
    }
    paint();
  };
  document.addEventListener("keydown", (e) => {
    if (moving || game.status().finished || e.target === slider) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      angle += (e.key === "ArrowLeft" ? -1 : 1) * Math.PI / (e.shiftKey ? 36 : 720);
      playSound("nudge");
      paint();
    }
  });
  fire.onclick = () => {
    if (moving || game.status().finished) return;
    moving = slider.disabled = left.disabled = right.disabled = fire.disabled = true;
    playSound("submit");
    const frames = game.play(shot());
    // Reduced motion: draw every frame at once, so the shot lands where it ends without the flight.
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const frame of frames) frame(ctx);
      return ready();
    }
    const start = performance.now();
    function animate(now: number) {
      const frame = frames[Math.max(0, Math.floor((now - start) * .06))];
      if (!frame) return ready();
      frame(ctx);
      requestAnimationFrame(animate);
    }
    requestAnimationFrame(animate);
  };
  ready();
}
