/**
 * What a finger, a pen or a mouse does at a control: it is asked when they
 * come down, move and go, and says what is set by that.
 */
import {
  fieldOf,
  listRowOf,
  onStep,
  rowOf,
  shareOf,
  trackOf,
  valueAt,
} from "./controls";

import { isTool, partAt, writeEnds } from "./tools";

import type { Control, Value } from "./controls";
import type { Session } from "./session";
import type { Box, XY } from "./shapes";

export type Did = {
  set?: readonly (readonly [value: Value, axis?: "x" | "y"])[];
  press?: boolean;
  /** its list opens */
  open?: boolean;
};
export type Hand = {
  control: string;
  kind: Control["kind"];
  down?(at: XY): Did | null;
  move?(at: XY): Did | null;
  /** `type`: a number is to be written with the keyboard */
  up?(at: XY): Did | "type" | null;
};

const isIn = ({ x, y, width, height }: Box, [px, py]: XY, by = 0) =>
  px >= x - by && px <= x + width + by && py >= y - by && py <= y + height + by;

export const handOf = (
  scene: {
    id: string;
    session: Session;
    boxes: ReadonlyMap<string, Box>;
  },
  list: { scene: string; control: string } | null,
  at: XY,
  miss: number,
): Hand | null => {
  const { session, boxes } = scene;
  if (list?.scene === scene.id) {
    const box = boxes.get(list.control);
    const control = session.controls.get(list.control);
    const chosen = control?.options.find((_, i) =>
      isIn(listRowOf(box!, i), at),
    );
    if (chosen) {
      return {
        control: list.control,
        kind: "dropdown",
        down: () => ({ open: true }),
        up: () => ({ set: [[chosen.value]] }),
      };
    }
  }
  // tools lie anywhere, not only where they were drawn
  for (const [id, box] of [...boxes].reverse()) {
    const { kind } = session.controls.get(id)!;
    const ends = isTool(kind) ? session.nowOf(id).ends! : [];
    const part = ends.length ? partAt(ends, at, miss) : null;
    if (part === null) {
      continue;
    }
    return {
      ...{ control: id, kind },
      move: (to) => {
        const [dx, dy] = [to[0] - at[0], to[1] - at[1]];
        const next = ends.map((end, i) => {
          if (part !== "all" && part !== i) {
            return end;
          }
          const place: XY = [end.at[0] + dx, end.at[1] + dy];
          const on =
            part === "all"
              ? null
              : session.bodyNear(place, Math.max(10, miss / 2));
          return { at: place, on };
        });
        return { set: [[writeEnds(next, box)]] };
      },
    };
  }
  const hits = (by: number) =>
    [...boxes]
      .reverse()
      .find(
        ([one, box]) =>
          !isTool(session.controls.get(one)!.kind) && isIn(box, at, by),
      );
  const [id, box] = hits(0) ?? hits(miss / 2) ?? [];
  if (!id || !box) {
    return null;
  }
  const control = session.controls.get(id)!;
  const { kind, min, max, minY, maxY, step, options } = control;
  const hand = { control: id, kind };
  /** done where it began, or not at all */
  const tap = (what: (at: XY) => Did | "type" | null): Hand => ({
    ...hand,
    up: (end) => (isIn(box, end, miss) ? what(end) : null),
  });

  switch (kind) {
    case "slider": {
      const [from, to] = trackOf(control, box);
      const set = ([x, y]: XY): Did => {
        const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
        const share =
          ((x - from[0]) * dx + (y - from[1]) * dy) / (dx * dx + dy * dy);
        return { set: [[valueAt(control, share)]] };
      };
      return { ...hand, down: set, move: set };
    }
    case "xy": {
      const field = fieldOf(control, box);
      const set = ([x, y]: XY): Did => ({
        set: [
          [valueAt(control, (x - field.x) / field.width), "x"],
          [
            valueAt(
              { min: minY, max: maxY, step, log: false, snaps: [] },
              1 - (y - field.y) / field.height,
            ),
            "y",
          ],
        ],
      });
      return { ...hand, down: set, move: set };
    }
    case "knob": {
      // up or to the right is more, as one turns it with a finger
      let last = at;
      let share = shareOf(
        Number(session.nowOf(id).value) || 0,
        min,
        max,
        control.log,
      );
      return {
        ...hand,
        move: (next) => {
          share += (next[0] - last[0] - (next[1] - last[1])) / 180;
          share = Math.min(1, Math.max(0, share));
          last = next;
          return { set: [[valueAt(control, share)]] };
        },
      };
    }
    case "toggle":
    case "checkbox":
      return tap(() => ({ set: [[session.nowOf(id).value !== true]] }));
    case "button":
      return tap(() => ({ press: true }));
    case "radio":
      return tap((end) => {
        const chosen = options.find((_, i) =>
          isIn(rowOf(box, options.length, i, 28), end),
        );
        return chosen ? { set: [[chosen.value]] } : null;
      });
    case "dropdown":
      return tap(() => ({
        open: !(list?.scene === scene.id && list.control === id),
      }));
    case "number":
      return tap(() => "type");
    case "stepper":
      return tap(([x]) => {
        const by =
          x < box.x + box.width / 3
            ? -1
            : x > box.x + (2 * box.width) / 3
            ? 1
            : 0;
        const now = Number(session.nowOf(id).value) || 0;
        return by
          ? { set: [[onStep(now + by * (step || 1), min, max, step)]] }
          : "type";
      });
    default:
      // a display takes nothing, and nothing behind it is meant
      return hand;
  }
};
