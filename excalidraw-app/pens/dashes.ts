/**
 * Dashed and dotted ink: when the pen is lifted, its stroke is cut into
 * pieces that belong together. Each is an ordinary stroke.
 */
import { randomId } from "@excalidraw/common";
import { newFreeDrawElement } from "@excalidraw/element";
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";

import type { ExcalidrawFreeDrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { inkWidth } from "../shapes/ink";
import { inkOf, shapeOf } from "../shapes/strokeParts";

import { previewDashes } from "./dashPreview";

import type { Ink } from "../shapes/strokeParts";
import type { Dash } from "./pens";

/** how long the pieces are and how far apart, in widths of the ink */
const PATTERNS: Record<Dash, readonly [on: number, off: number]> = {
  dash: [3, 3],
  dot: [0.05, 2],
};
/** a scribble isn't worth more */
const MOST = 400;

/** Cuts a stroke into pieces `on` long, `off` apart, along its way. */
export const cutDashes = (
  points: readonly Ink[],
  on: number,
  off: number,
): Ink[][] => {
  const pieces: Ink[][] = [];
  let piece: Ink[] | null = points.length ? [points[0]] : null;
  let left = on;
  for (let i = 1; i < points.length; i++) {
    let from = points[i - 1];
    const to = points[i];
    let length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    while (length > left) {
      const t = left / length;
      const cut: Ink = [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t,
      ];
      length -= left;
      from = cut;
      if (piece) {
        pieces.push([...piece, cut]);
        piece = null;
        left = off;
      } else {
        piece = [cut];
        left = on;
      }
    }
    left -= length;
    piece?.push(to);
  }
  if (piece && piece.length > 1) {
    pieces.push(piece);
  }
  return pieces;
};

/** However hard the pen is pressed: else the dashes would move meanwhile. */
const lengthsOf = (dash: Dash, stroke: ExcalidrawFreeDrawElement) => {
  const width = inkWidth({ ...stroke, pressures: [] });
  return PATTERNS[dash].map((times) => times * width);
};

/** Dashes a stroke that has just begun, once the pen is lifted. */
export const dashLater = (
  api: ExcalidrawImperativeAPI,
  id: string,
  dash: Dash,
  container: HTMLElement | null,
) => {
  const endPreview =
    container &&
    previewDashes(api, container, id, (stroke) => lengthsOf(dash, stroke));
  const stop = (event: PointerEvent) => {
    endPreview?.();
    window.removeEventListener("pointerup", stop, true);
    window.removeEventListener("pointercancel", stop, true);
    const all = api.getSceneElementsIncludingDeleted();
    const stroke = all.find(
      (el): el is typeof el & ExcalidrawFreeDrawElement => el.id === id,
    );
    if (
      event.type !== "pointerup" ||
      !stroke ||
      stroke.isDeleted ||
      // it became a shape, or was the first of two fingers
      api.getAppState().newElement?.id !== id
    ) {
      return;
    }
    const [on, off] = lengthsOf(dash, stroke);
    const pieces = cutDashes(inkOf(stroke), on, off);
    if (pieces.length < 2 || pieces.length > MOST) {
      return;
    }
    const group = randomId();
    const pressed = stroke.pressures.length > 0;
    api.updateScene({
      // deleted, not left out: others in the room have seen the stroke
      elements: all.flatMap((el) =>
        el.id === id
          ? [
              newElementWith(el, { isDeleted: true }),
              ...pieces.map((piece) => ({
                ...newFreeDrawElement({
                  ...stroke,
                  ...shapeOf(piece, pressed),
                  boundElements: null,
                }),
                id: randomId(),
                index: null,
                groupIds: [group, ...stroke.groupIds],
              })),
            ]
          : [el],
      ),
      // the editor has nothing left to finish, and records what there is
      appState: { newElement: null },
      captureUpdate: CaptureUpdateAction.EVENTUALLY,
    });
  };
  window.addEventListener("pointerup", stop, true);
  window.addEventListener("pointercancel", stop, true);
};
