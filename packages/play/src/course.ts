import { PALETTE as colors, pickLine } from "@purrhaps/theme";
import { aim, disc, line } from "./aim";
import { start } from "./game";
import { history, type Point, type Shot } from "./motion";

export type Context = CanvasRenderingContext2D;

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

interface Course<State extends Point> {
  label: string;
  action: string;
  initial: () => State;
  simulate(state: State, shot: Shot, capture?: (frame: State) => void): void;
  draw(ctx: Context, state: State, shot: Shot | null): void;
  title(state: State, used: number): string;
  hint: string;
  won(state: State): boolean;
  score(state: State, used: number): string;
}

export function course<State extends Point>(limit: number, game: Course<State>) {
  start(limit, (seed, saved, client) => {
    const shots = history(saved, limit);
    const state = game.initial();
    for (const shot of shots) {
      if (game.won(state)) throw new Error("Shot after game ended.");
      game.simulate(state, shot);
    }
    const outcome = () => game.won(state) ? "won" : "lost";
    aim({
      label: game.label,
      action: game.action,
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
        return {
          title: finished ? pickLine(outcome(), seed) : game.title(state, shots.length),
          hint: finished ? game.score(state, shots.length) : game.hint,
          finished, limit, used: shots.length,
        };
      },
      finish() {
        client.complete({ outcome: outcome(), tries: shots.length, shareBody: game.score(state, shots.length) });
      },
    });
  });
}
