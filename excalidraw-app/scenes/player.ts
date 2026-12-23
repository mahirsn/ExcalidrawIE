/**
 * A scene in motion, without a screen: its clock, its physics, and what is
 * known of it at a moment. Time goes in steps of one size, whatever the
 * screen can show, so that the same scene always does the same.
 */
import { createMotion } from "../physics/engine";

import type { Matrix, Motion } from "../physics/engine";
import type { Scene, XY } from "../physics/scene";

/** the length of a step, in seconds */
export const TICK = 1 / 120;
/** after a pause of the screen, no more than this is made up for */
const LONGEST = 0.05;

export type BodyState = {
  id: string;
  /** the middle, in units of the drawing */
  x: number;
  y: number;
  /** degrees, clockwise as in the drawing */
  angle: number;
  /** m/s, to the right and up */
  vx: number;
  vy: number;
  speed: number;
  /** rad/s, clockwise */
  spin: number;
  /** m/s² over the last step */
  ax: number;
  ay: number;
  mass: number;
  /** J; the potential one from where it began */
  kinetic: number;
  potential: number;
  /** N, of surfaces: straight from them and along */
  normal: number;
  friction: number;
  touches: boolean;
};
export type SceneState = {
  /** seconds, and steps, since the start */
  time: number;
  step: number;
  bodies: BodyState[];
  links: { id: string; type: string; length: number; force: number }[];
};

export type Player = {
  readonly physics: Scene | null;
  readonly motion: Motion | null;
  /** what moves, by the ids of its elements */
  readonly parts: readonly { readonly ids: readonly string[] }[];
  /** where each part is now, between two steps as the screen needs it */
  places(): Matrix[];
  time(): number;
  steps(): number;
  /** Goes on by one step. */
  tick(): void;
  /** Goes on by so much time; `after` hears of every step. */
  advance(seconds: number, after?: () => void): void;
  reset(): void;
  state(): SceneState;
};

export const createPlayer = (physics: Scene | null): Player => {
  const motion = physics && createMotion(physics);
  const matrices = () => motion?.parts.map((part) => part.matrix()) ?? [];
  let steps = 0;
  let rest = 0;
  let last = matrices();
  let now = last;

  const tick = () => {
    motion?.tick(TICK);
    steps++;
  };
  /** where each began, which its potential energy is told from */
  const heights = new Map(
    (physics?.bodies ?? []).map(({ ids: [id] }) => [
      id,
      motion!.read(id)!.at[1],
    ]),
  );

  return {
    physics,
    motion,
    parts: motion?.parts ?? [],
    places: () => {
      const share = rest / TICK;
      return now.map((matrix, i) =>
        last[i]
          ? (matrix.map(
              (part, k) => last[i][k] + (part - last[i][k]) * share,
            ) as unknown as Matrix)
          : matrix,
      );
    },
    time: () => steps * TICK,
    steps: () => steps,
    tick: () => {
      tick();
      rest = 0;
      last = matrices();
      now = last;
    },
    advance: (seconds, after) => {
      rest += Math.min(LONGEST, Math.max(0, seconds));
      let left = Math.floor(rest / TICK);
      rest -= left * TICK;
      while (left > 0) {
        if (left === 1) {
          last = matrices();
        }
        tick();
        after?.();
        left--;
        if (!left) {
          now = matrices();
        }
      }
    },
    reset: () => {
      motion?.reset();
      steps = 0;
      rest = 0;
      last = matrices();
      now = last;
    },
    state: () => ({
      time: steps * TICK,
      step: steps,
      bodies: (physics?.bodies ?? []).map(({ ids: [id] }) => {
        const body = motion!.read(id)!;
        const [vx, vy] = body.speed;
        const speed = Math.hypot(vx, vy);
        const long = ([x, y]: XY) => Math.hypot(x, y);
        return {
          id,
          x: body.at[0] * 100,
          y: body.at[1] * 100,
          angle: (body.angle * 180) / Math.PI,
          vx,
          vy: -vy,
          speed,
          spin: body.spin,
          ax: body.acceleration[0],
          ay: -body.acceleration[1],
          mass: body.mass,
          kinetic: (body.mass * speed ** 2 + body.inertia * body.spin ** 2) / 2,
          potential: long(body.weight) * (heights.get(id)! - body.at[1]),
          normal: long(body.normal),
          friction: long(body.friction),
          touches: body.touches,
        };
      }),
      links: (physics?.links ?? []).map(({ id, type }) => ({
        id,
        type,
        ...motion!.readLink(id)!,
      })),
    }),
  };
};
