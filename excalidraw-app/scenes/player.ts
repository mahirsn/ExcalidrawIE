/**
 * A scene in motion, without a screen: its clock, its physics, and what is
 * known of it at a moment. Time goes in steps of one size, whatever the
 * screen can show, so that the same scene always does the same.
 */
import { createMotion } from "../physics/engine";

import type { tellLight } from "../optics/measure";
import type { HeldMotion, Matrix, Motion, Pinned } from "../physics/engine";
import type { Scene, XY } from "../physics/scene";
import type { Told as ToldCircuit } from "../circuits/scene";
import type { GasPlay } from "../gas/scene";
import type { HeatPlay } from "../heat/scene";
import type { VesselPlay } from "../vessels/scene";
import type { SolutionPlay } from "../matter/solutions";
import type { Told } from "../waves/scene";
import type { Same } from "./same";

/** the length of a step, in seconds */
export const TICK = 1 / 120;
/** after a pause of the screen, no more than this is made up for */
const LONGEST = 0.05;
/**
 * What is this far away from everything, in metres, and holds on to nothing,
 * doesn't come back: it would fall ever faster, and nobody sees it. What was
 * thrown up does, so there it may be twice as far.
 */
const ABYSS = 500;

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
  /** it fell out of the scene and was taken out of what happens */
  gone?: true;
};
export type SceneState = {
  /** seconds, and steps, since the start */
  time: number;
  step: number;
  bodies: BodyState[];
  links: { id: string; type: string; length: number; force: number }[];
  /** rad and rad/s clockwise, N·m */
  hinges?: ({ id: string } & Pinned)[];
  /** images, angles, and what comes to screens */
  light?: ReturnType<typeof tellLight>;
  /** tanks of water: what is sent there, and what is measured */
  waves?: Told[];
  /** what flows through each part, and what is at it */
  circuit?: ToldCircuit;
  /** how warm each gas is, and how hard it pushes */
  gas?: ReturnType<GasPlay["tell"]>;
  /** how warm each body is, and how much of it is molten or steam */
  heat?: ReturnType<HeatPlay["tell"]>;
  /** of each vessel: kPa, l, mol, K, and shares of its gases */
  vessels?: ReturnType<VesselPlay["tell"]>;
  /** what is dissolved, and what lies at the bottom: g in 100 g, and kg */
  solutions?: ReturnType<SolutionPlay["tell"]>;
  /** what moves by steps of its own: its middle, and how it looks */
  animated?: {
    id: string;
    x: number;
    y: number;
    angle: number;
    scale: number;
    opacity: number;
  }[];
};

export type HeldPlayer = {
  steps: number;
  rest: number;
  gone: ReadonlySet<string>;
  motion: HeldMotion | null;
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
  hold(): HeldPlayer;
  /** Goes on at the same moment, with what is still the same. */
  takeOver(
    held: HeldPlayer,
    same: Same,
    drawn: ReadonlyMap<string, readonly XY[]>,
  ): void;
  state(): SceneState;
};

export const createPlayer = (physics: Scene | null, fine = 1): Player => {
  const motion = physics && createMotion(physics, fine);
  const matrices = () => motion?.parts.map((part) => part.matrix()) ?? [];
  let steps = 0;
  let gone = new Set<string>();
  const loose = (physics?.bodies ?? []).flatMap(({ ids: [id] }, i) =>
    physics!.links.some(({ from, to }) => from.body === i || to.body === i) ||
    physics!.pins?.some(({ body, on }) => body === i || on === i)
      ? []
      : id,
  );
  /** all that could hold or stop something lies between these, in metres */
  const [left, top, right, bottom] = (() => {
    const points = [
      ...(physics?.bodies ?? []).map(({ middle }) => middle),
      ...(physics?.grounds ?? []).flatMap((ground) => ground.points),
    ];
    const [xs, ys] = [0, 1].map((i) => points.map((point) => point[i] / 100));
    return [
      Math.min(...xs) - ABYSS,
      Math.min(...ys) - 2 * ABYSS,
      Math.max(...xs) + ABYSS,
      Math.max(...ys) + ABYSS,
    ];
  })();
  let rest = 0;
  let last = matrices();
  let now = last;

  const tick = () => {
    motion?.tick(TICK);
    steps++;
    for (const id of loose) {
      if (!gone.has(id)) {
        const [x, y] = motion!.read(id)!.at;
        if (x < left || x > right || y < top || y > bottom) {
          motion!.stop(id);
          gone.add(id);
        }
      }
    }
  };
  const stored = new Map(
    (physics?.bodies ?? []).map(({ ids: [id] }) => [
      id,
      motion!.read(id)!.stored,
    ]),
  );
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
      gone = new Set();
      steps = 0;
      rest = 0;
      last = matrices();
      now = last;
    },
    hold: () => ({
      ...{ steps, rest, gone: new Set(gone) },
      motion: motion?.hold() ?? null,
    }),
    takeOver: (held, same, drawn) => {
      if (held.motion) {
        motion?.takeOver(held.motion, same, drawn);
      }
      gone = new Set([...held.gone].filter(same.placed));
      ({ steps, rest } = held);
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
          potential:
            long(body.weight) * (heights.get(id)! - body.at[1]) +
            body.stored -
            stored.get(id)!,
          normal: long(body.normal),
          friction: long(body.friction),
          touches: body.touches,
          ...(gone.has(id) && { gone: true as const }),
        };
      }),
      links: (physics?.links ?? []).map(({ id, type }) => ({
        id,
        type,
        ...motion!.readLink(id)!,
      })),
      ...(physics?.pins && {
        hinges: physics.pins.map(({ id }) => ({
          id,
          ...motion!.readPin(id)!,
        })),
      }),
    }),
  };
};
