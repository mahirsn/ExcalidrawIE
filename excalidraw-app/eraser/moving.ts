/**
 * What moves in a scene that plays, or was stopped on its way: it is seen
 * elsewhere than the document has it. The erasers ask here, so that they take
 * it where it is seen, and don't find it where it began.
 */
import type { Spot } from "./split";

export type Moving = {
  /** all that is painted by a scene now */
  ids: ReadonlySet<string>;
  /** the bodies that an eraser meets on its way, with all that they are of */
  touched(from: Spot, to: Spot, radius: number): string[];
};

let ask: (() => Moving) | null = null;

/** Returns what ends it. */
export const tellMoving = (next: () => Moving) => {
  ask = next;
  return () => {
    if (ask === next) {
      ask = null;
    }
  };
};

/** Null when nothing moves. */
export const movingNow = (): Moving | null => {
  const now = ask?.();
  return now?.ids.size ? now : null;
};
