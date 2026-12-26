/**
 * What of a scene is still as it was after somebody changed its drawing
 * while it played: that goes on, and all else begins where it was put.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

/** of the thing with this id */
export type Is = (id: string) => boolean;
export type Same = {
  /** it lies where it lay and has the same shape: it keeps its way */
  placed: Is;
  /** and is of the same matter and does the same: it keeps all it holds */
  whole: Is;
};

const placeOf = (element: ExcalidrawElement) =>
  JSON.stringify([
    ...[element.type, element.x, element.y, element.width, element.height],
    ...[element.angle, element.groupIds],
    "points" in element ? element.points : null,
  ]);

export const sameIn = (
  before: readonly ExcalidrawElement[],
  now: readonly ExcalidrawElement[],
): Same => {
  const known = new Map(before.map((element) => [element.id, element]));
  const placed = new Set<string>();
  const whole = new Set<string>();
  for (const element of now) {
    const was = known.get(element.id);
    if (was && placeOf(was) === placeOf(element)) {
      placed.add(element.id);
      if (
        JSON.stringify(was.customData ?? {}) ===
        JSON.stringify(element.customData ?? {})
      ) {
        whole.add(element.id);
      }
    }
  }
  return { placed: (id) => placed.has(id), whole: (id) => whole.has(id) };
};

/** Those of `held` for which it is true. */
export const only = <T>(held: ReadonlyMap<string, T>, is: Is) =>
  new Map([...held].filter(([id]) => is(id)));
