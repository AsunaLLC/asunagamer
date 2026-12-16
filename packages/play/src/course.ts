import type { IntroOptions } from "@purrhaps/game-kit";
import type { CompleteResult } from "@purrhaps/sdk";
import { PALETTE as colors, pickLine } from "@purrhaps/theme";
import { aim, disc, line } from "./aim";
import { type ParsePuzzle, start } from "./game";
import { history, type Point, type Shot } from "./motion";

export type { IntroOptions };
export type Context = CanvasRenderingContext2D;
export type CourseResult = Omit<CompleteResult, "tries">;

export function field(ctx: Context, background: string) {
  ctx.clearRect(-16, -16, 332, 512);
  ctx.fillStyle = colors.ink;
  ctx.beginPath();
  ctx.roundRect(-16, -16, 332, 512, 22);
  ctx.fill();
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 300, 480);
  for (let y = 60; y < 480; y += 60) {
    for (const x of [-8, 308]) disc(ctx, { x, y }, 2, colors.cream);
  }
}

export function drawBall(ctx: Context, point: Point, shot: Shot | null) {
  if (shot) {
    const length = 48 + shot.power * .9;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 300, 480);
    ctx.clip();
    ctx.setLineDash([6, 5]);
    line(ctx, point, {
      x: point.x + length * Math.cos(shot.angle),
      y: point.y + length * Math.sin(shot.angle),
    }, colors.ink, 3);
    ctx.restore();
  }
  disc(ctx, point, 10, colors.ink);
  disc(ctx, point, 7.5, colors.paper);
}

export interface CourseBase<State extends Point> {
  label: string;
  action: string;
  initial: () => State;
  simulate(state: State, shot: Shot, capture?: (frame: State) => void): void;
  draw(ctx: Context, state: State, shot: Shot | null): void;
  title(state: State, used: number): string;
  hint: string;
  won(state: State): boolean;
  /** End-of-game status banner text (or fallback share body for legacy callers). */
  score?(state: State, used: number): string;
  /** Structured result builder for standardized Purrhaps scoring. */
  result?(state: State, used: number): CourseResult;
  /** Optional results review renderer shown below the canvas once finished and on reopen. */
  review?(container: HTMLElement, state: State, used: number, result: CourseResult): void;
}

export type Course<State extends Point> = CourseBase<State> &
  ({ result(state: State, used: number): CourseResult } | { score(state: State, used: number): string });

/**
 * An aim-and-shoot game. `parse` validates the day's payload; `build` turns
 * it into the course (layout, physics and drawing for that puzzle).
 */
export function course<P, State extends Point>(
  limit: number,
  parse: ParsePuzzle<P>,
  build: (puzzle: P) => Course<State>,
  options: { intro?: IntroOptions } = {},
) {
  start(limit, parse, (puzzle, saved, client, { introButton, seed }) => {
    const game = build(puzzle);
    const shots = history(saved, limit);
    const state = game.initial();
    for (const shot of shots) {
      if (game.won(state)) throw new Error("Shot after game ended.");
      game.simulate(state, shot);
    }
    const resolveResult = (): CourseResult => {
      if (game.result) return game.result(state, shots.length);
      const text = game.score ? game.score(state, shots.length) : "";
      return { outcome: game.won(state) ? "won" : "lost", shareBody: text };
    };
    aim({
      label: game.label,
      action: game.action,
      intro: introButton,
      origin: () => state,
      initialAngle: () => -Math.PI / 2,
      draw: (ctx, shot) => game.draw(ctx, state, shot),
      play(shot) {
        shots.push(shot);
        client.saveState(shots);
        client.reportGuess(shots.length);
        const frames: Array<(ctx: Context) => void> = [];
        game.simulate(state, shot, (frame) => frames.push((ctx) => game.draw(ctx, frame, null)));
        return frames;
      },
      status() {
        const finished = shots.length === limit || game.won(state);
        if (!finished) {
          return { title: game.title(state, shots.length), hint: game.hint, finished, limit, used: shots.length };
        }
        const final = resolveResult();
        const hintText = game.score ? game.score(state, shots.length) : (final.scoreLabel ?? final.shareBody);
        return { title: pickLine(final.outcome, seed), hint: hintText, finished, limit, used: shots.length };
      },
      review: game.review
        ? (container) => game.review!(container, state, shots.length, resolveResult())
        : undefined,
      finish() {
        client.complete({ ...resolveResult(), tries: shots.length });
      },
    });
  }, { intro: options.intro });
}
