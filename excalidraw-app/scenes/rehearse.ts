/**
 * Uses a scene as somebody would, without a screen: drags things to their
 * places, taps, moves controls, at times that were said before. What a hand
 * couldn't take, this can't either.
 */
import { middleOf } from "../behaviors/play";

import { TICK } from "./player";

import type { Unit } from "../behaviors/play";
import type { Value } from "./controls";
import type { Session } from "./session";

/** One thing to do, `at` so many seconds. */
export type Order = {
  at?: number;
  /** the id of a thing, and where to: another thing, or a place */
  drag?: string;
  to?: string | readonly [number, number];
  tap?: string;
  /** a control, by name or id */
  set?: string;
  value?: Value;
  press?: string;
  reset?: boolean;
};
export type Did = Order & {
  at: number;
  /** when it was done, in seconds of the scene */
  time: number;
  result: /** in its place; in that of another, so it went back; somewhere */
  | "right"
    | "wrong"
    | "free"
    | "tapped"
    | "set"
    | "pressed"
    | "reset"
    /** it isn't shown; it is in its place for good; it can't be taken */
    | "hidden"
    | "placed"
    | "fixed"
    /** something else lies on it, and a hand would take that */
    | "covered"
    | "missing"
    /** the test was over before */
    | "late";
};
export type Exercise = {
  /** the steps whose things are all in their places */
  done: number[];
  things: {
    id: string;
    x: number;
    y: number;
    shown: boolean;
    placed: boolean;
  }[];
};

const MOST = 200;

export const rehearse = (session: Session, orders: readonly Order[]) => {
  const { play } = session;
  const waiting = orders
    .slice(0, MOST)
    .map((order) => ({ ...order, at: Math.max(0, Number(order.at) || 0) }))
    .sort((a, b) => a.at - b.at);
  const done: Did[] = [];
  const unitOf = (id: unknown) =>
    play.units.find(({ ids }) => ids.includes(id as string));
  const controlOf = (wanted: unknown) =>
    session.controls.has(wanted as string)
      ? (wanted as string)
      : [...session.controls].find(([, { name }]) => name === wanted)?.[0];
  /** What keeps a hand from it, if anything. */
  const kept = (unit: Unit, how: "drag" | "click") =>
    !unit.shown
      ? "hidden"
      : how === "drag" && unit.placed
      ? "placed"
      : !(how === "drag" ? unit.behavior?.drag : unit.behavior?.click.length)
      ? "fixed"
      : play.at(middleOf(unit), 0) !== unit
      ? "covered"
      : null;

  const act = (order: Order): Did["result"] => {
    const { drag, to, tap, set, value, press } = order;
    if (order.reset) {
      session.reset();
      return "reset";
    }
    if (set !== undefined || press !== undefined) {
      const id = controlOf(set ?? press);
      if (!id) {
        return "missing";
      }
      if (set === undefined) {
        const actions = session.press(id);
        if (actions.includes("reset")) {
          session.reset();
        }
        return "pressed";
      }
      session.set(id, value ?? 0);
      return "set";
    }
    const unit = unitOf(drag ?? tap);
    if (!unit) {
      return "missing";
    }
    const why = kept(unit, drag ? "drag" : "click");
    if (why) {
      return why;
    }
    if (!drag) {
      play.tap(unit);
      session.played();
      return "tapped";
    }
    const place = typeof to === "string" ? unitOf(to) : null;
    const goal = place ? middleOf(place) : Array.isArray(to) ? to : null;
    if (!goal) {
      return "missing";
    }
    play.move(unit, goal[0] - unit.middle[0], goal[1] - unit.middle[1]);
    const how = play.drop(unit);
    session.played();
    return how;
  };

  return {
    /** Does all that is due by then. */
    until: (time: number) => {
      while (waiting.length && waiting[0].at <= time + TICK / 2) {
        const order = waiting.shift()!;
        done.push({ ...order, time, result: act(order) });
      }
    },
    did: (): Did[] => [
      ...done,
      ...waiting.map((order) => ({
        ...order,
        time: session.player().time(),
        result: "late" as const,
      })),
    ],
    exercise: (): Exercise | null => {
      const things = play.units.filter(({ behavior }) => behavior);
      return things.length
        ? {
            done: play.done(),
            things: things.map((unit) => {
              const [x, y] = middleOf(unit);
              const { id, shown, placed } = unit;
              return { id, x, y, shown, placed };
            }),
          }
        : null;
    },
  };
};
