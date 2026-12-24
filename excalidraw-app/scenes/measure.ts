/**
 * Plays a scene without a screen and tells what happened: for tests, and for
 * whoever asks from outside. It works on what it is given and nothing else.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { mechanismOf } from "./kind";
import { TICK } from "./player";
import { rehearse } from "./rehearse";
import { createSession } from "./session";

import type { Place, Value } from "./controls";
import type { Mechanism } from "./kind";
import type { SceneState } from "./player";
import type { Did, Exercise, Order } from "./rehearse";
import type { Problem, Session } from "./session";

/**
 * How a test ended. Only `passed` says that something is as it should be:
 * `measured` is what there is to say when nobody told what to expect.
 */
export type Outcome =
  | "passed"
  | "failed"
  | "measured"
  | "invalid_configuration"
  | "no_simulatable_parts"
  | "unsupported_mechanism";
/** What should be measured, and how far it may be off. */
export type Expected = Place & {
  value: number | boolean;
  tolerance: number;
  /** in seconds; at the end if it isn't said */
  at?: number;
};

export type Measured = {
  outcome: Outcome;
  /** why, where that isn't told by the rest */
  reasons: string[];
  mechanism: Mechanism;
  expected: (Expected & {
    measured: Value | null;
    /** how far off it is, and as a share of what was expected */
    error: number | null;
    relative: number | null;
    passed: boolean;
  })[];
  /** what was done to it, and how that went */
  script: Did[];
  exercise: Exercise | null;
  /** when each body was wholly out of the frame first, in seconds */
  left: Record<string, number>;
  /** when each was so far away that it was taken out, in seconds */
  gone: Record<string, number>;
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
  /** false: something became infinite or no number. True proves nothing. */
  sound: boolean;
  /** how long a step took to reckon, in ms: the median, and 95 in 100 */
  cost: { half: number; most: number };
  /** what each control shows at the end, by its name or else its id */
  controls: Record<string, Value | null>;
  /** bindings that do nothing, and why */
  problems: readonly Problem[];
};

export const LONGEST_TEST = 120;

export type Task = {
  /** x, y, width and height: places are told from its corner */
  frame?: readonly [number, number, number, number];
  expect?: readonly Expected[];
  /** what somebody does meanwhile */
  script?: readonly Order[];
  steps: number;
  /** steps between two samples */
  every: number;
  /** set before it begins, by name or id */
  controls?: Record<string, unknown>;
  /** how much finer the steps of the engine are */
  fine?: number;
};

/** Watches a scene from its start on, on a screen or without one. */
export const createMeter = (
  session: Session,
  parts: readonly ExcalidrawElement[],
  { frame, expect = [], script = [], steps, every, controls = {} }: Task,
) => {
  const mechanism = mechanismOf(parts);
  const hands = rehearse(session, script);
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
  const samples = [session.state()];
  const start = energyOf(samples[0]);
  let [most, end, worstGap, sound] = [start, start, 0, true];
  const costs: number[] = [];
  const [left, gone]: Record<string, number>[] = [{}, {}];
  const sizes = new Map(
    (player.physics?.bodies ?? []).map(({ ids: [id], radius, corners }) => [
      id,
      radius ?? Math.max(...corners.map(([x, y]) => Math.hypot(x, y))),
    ]),
  );
  const isOut = ({ id, x, y }: SceneState["bodies"][number]) => {
    const size = sizes.get(id) ?? 0;
    return (
      !!frame &&
      (x + size < frame[0] ||
        y + size < frame[1] ||
        x - size > frame[0] + frame[2] ||
        y - size > frame[1] + frame[3])
    );
  };
  const wanted = expect.map((one) => ({
    ...one,
    at: Math.min(one.at ?? Infinity, steps * TICK),
  }));
  const found = new Map<Expected, Value | null>();
  const look = () => {
    for (const one of wanted) {
      if (!found.has(one) && session.player().time() >= one.at - TICK / 2) {
        found.set(one, session.current(one));
      }
    }
  };
  look();
  hands.until(session.player().time());
  let ticks = 0;

  /** After every step; `cost` is what it took, in ms. False: it is over. */
  const step = (cost?: number): boolean => {
    ticks++;
    if (cost !== undefined) {
      costs.push(cost);
    }
    const player = session.player();
    const state = session.state();
    look();
    for (const body of state.bodies) {
      const { id, touches, spin } = body;
      if (!(id in left) && isOut(body)) {
        left[id] = state.time;
      }
      if (body.gone && !(id in gone)) {
        gone[id] = state.time;
      }
      if (touches && !(id in firstContact)) {
        firstContact[id] = state.time;
      }
      mostSpin[id] = Math.max(mostSpin[id] ?? 0, Math.abs(spin));
    }
    end = energyOf(state);
    most = Math.max(most, end);
    worstGap = Math.max(worstGap, player.motion?.gaps() ?? 0);
    if (ticks % every === 0 || ticks === steps) {
      samples.push(state);
    }
    if (player.motion && !player.motion.sound()) {
      sound = false;
      return false;
    }
    hands.until(session.player().time());
    return ticks < steps;
  };

  const result = (): Measured => {
    const compared = wanted.map((one) => {
      const measured = found.get(one) ?? null;
      const [is, should] = [Number(measured), Number(one.value)];
      const error = measured === null ? null : Math.abs(is - should);
      return {
        ...one,
        measured,
        error,
        relative: error === null || !should ? null : error / Math.abs(should),
        passed: error !== null && error <= one.tolerance,
      };
    });
    const did = hands.did();
    const reasons = [
      ...session.problems.map(
        ({ control, what, detail }) =>
          `The control "${nameOf(
            control,
          )}" is not tied as it should be: ${what}${
            detail ? ` (${detail})` : ""
          }.`,
      ),
      ...compared
        .filter(({ measured }) => measured === null)
        .map(({ of, property }) => `"${of}" has no "${property}" to read.`),
      ...did
        .filter(({ result }) => result === "missing" || result === "late")
        .map(
          ({ result, time, ...order }) =>
            `${
              result === "late"
                ? "The test ends before"
                : "There is nothing like that"
            }: ${JSON.stringify(order)}.`,
        ),
    ];
    const outcome = ((): Outcome => {
      if (reasons.length) {
        return "invalid_configuration";
      }
      if (mechanism.kind === "html_simulation") {
        reasons.push(
          "All that goes on here is inside a page of HTML, which is kept apart: nothing of it can be measured.",
        );
        return "unsupported_mechanism";
      }
      if (mechanism.kind === "drawing") {
        reasons.push("Nothing in it moves, can be used or is reckoned.");
        return "no_simulatable_parts";
      }
      if (!sound) {
        reasons.push("Something became infinite.");
        return "failed";
      }
      if (compared.length) {
        return compared.every(({ passed }) => passed) ? "passed" : "failed";
      }
      reasons.push("Nothing was expected, so nothing was proved.");
      return "measured";
    })();
    costs.sort((a, b) => a - b);
    const costAt = (share: number) =>
      costs[Math.min(costs.length - 1, Math.floor(costs.length * share))] ?? 0;
    return {
      outcome,
      reasons,
      mechanism,
      expected: compared,
      script: did,
      exercise: hands.exercise(),
      left,
      gone,
      steps: session.player().steps(),
      seconds: session.player().steps() * TICK,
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

  return { step, result, ticks: () => ticks, tick: TICK };
};

/** A copy of a scene, as fast as it can be reckoned. */
export const measure = (
  parts: readonly ExcalidrawElement[],
  { isCancelled, ...task }: Task & { isCancelled?: () => boolean },
): Measured | null => {
  const { frame, fine } = task;
  const session = createSession(parts, {
    origin: frame && [frame[0], frame[1]],
    fine,
  });
  const meter = createMeter(session, parts, task);
  let goesOn = task.steps > 0;
  while (goesOn) {
    const before = performance.now();
    session.tick();
    goesOn = meter.step(performance.now() - before);
    if (isCancelled?.()) {
      return null;
    }
  }
  return meter.result();
};
