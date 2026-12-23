/**
 * Plays a scene without a screen and tells what happened: for tests, and for
 * whoever asks from outside. It works on what it is given and nothing else.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { TICK } from "./player";
import { createSession } from "./session";

import type { Value } from "./controls";
import type { SceneState } from "./player";
import type { Problem } from "./session";

export type Measured = {
  steps: number;
  seconds: number;
  /** at the start, then at every so many steps */
  samples: SceneState[];
  /** when each body first touched something, in seconds */
  firstContact: Record<string, number>;
  /** the fastest each has turned, in rad/s */
  mostSpin: Record<string, number>;
  /** J, of motion and height together: at the start, the most, at the end */
  energy: { start: number; most: number; end: number };
  /** how far joints came apart at worst, in metres */
  worstGap: number;
  /** false: something became infinite or no number */
  sound: boolean;
  /** how long a step took to reckon, in ms: the median, and 95 in 100 */
  cost: { half: number; most: number };
  /** what each control shows at the end, by its name or else its id */
  controls: Record<string, Value | null>;
  /** bindings that do nothing, and why */
  problems: readonly Problem[];
};

export const LONGEST_TEST = 120;

export const measure = (
  parts: readonly ExcalidrawElement[],
  {
    steps,
    every,
    isCancelled,
    controls = {},
    origin,
  }: {
    origin?: readonly [number, number];
    steps: number;
    every: number;
    isCancelled?: () => boolean;
    /** set before it begins, by name or id */
    controls?: Record<string, unknown>;
  },
): Measured | null => {
  const session = createSession(parts, { origin });
  const nameOf = (id: string) => session.controls.get(id)!.name || id;
  for (const id of session.controls.keys()) {
    const value = controls[id] ?? controls[nameOf(id)];
    if (["number", "boolean", "string"].includes(typeof value)) {
      session.set(id, value as Value);
    }
  }
  const player = session.player();
  const firstContact: Record<string, number> = {};
  const mostSpin: Record<string, number> = {};
  const energyOf = ({ bodies }: SceneState) =>
    bodies.reduce((sum, body) => sum + body.kinetic + body.potential, 0);
  const samples = [player.state()];
  const start = energyOf(samples[0]);
  let [most, end, worstGap, sound] = [start, start, 0, true];
  const costs: number[] = [];
  for (let i = 1; i <= steps; i++) {
    const before = performance.now();
    session.tick();
    costs.push(performance.now() - before);
    const state = player.state();
    for (const { id, touches, spin } of state.bodies) {
      if (touches && !(id in firstContact)) {
        firstContact[id] = state.time;
      }
      mostSpin[id] = Math.max(mostSpin[id] ?? 0, Math.abs(spin));
    }
    end = energyOf(state);
    most = Math.max(most, end);
    worstGap = Math.max(worstGap, player.motion?.gaps() ?? 0);
    if (i % every === 0 || i === steps) {
      samples.push(state);
    }
    if (player.motion && !player.motion.sound()) {
      sound = false;
      break;
    }
    if (isCancelled?.()) {
      return null;
    }
  }
  costs.sort((a, b) => a - b);
  const costAt = (share: number) =>
    costs[Math.min(costs.length - 1, Math.floor(costs.length * share))] ?? 0;
  return {
    steps: player.steps(),
    seconds: player.steps() * TICK,
    samples,
    firstContact,
    mostSpin,
    energy: { start, most, end },
    worstGap,
    sound,
    cost: { half: costAt(0.5), most: costAt(0.95) },
    controls: Object.fromEntries(
      [...session.controls.keys()].map((id) => [
        nameOf(id),
        session.nowOf(id).value,
      ]),
    ),
    problems: session.problems,
  };
};
