/**
 * Straight lines with the pen: while it draws, a stroke is kept to its two
 * ends, level or upright when it nearly is. It stays an ordinary stroke.
 */
import { pointFrom } from "@excalidraw/math";

import type { ExcalidrawFreeDrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { LocalPoint } from "@excalidraw/math";

/** so near to level or upright is meant as such: about 4 degrees */
const NEARLY = 0.07;

export const straighten = (x: number, y: number): [number, number] =>
  Math.abs(y) < Math.abs(x) * NEARLY
    ? [x, 0]
    : Math.abs(x) < Math.abs(y) * NEARLY
    ? [0, y]
    : [x, y];

/** Keeps a stroke that has just begun straight until the pen is lifted. */
export const keepStraight = (api: ExcalidrawImperativeAPI, id: string) => {
  let frame = 0;

  const strokeOf = () => {
    const stroke = api.getSceneElementsMapIncludingDeleted().get(id as any) as
      | ExcalidrawFreeDrawElement
      | undefined;
    return stroke && !stroke.isDeleted && stroke.points.length > 1
      ? stroke
      : null;
  };

  const straightenStroke = () => {
    const stroke = strokeOf();
    if (!stroke) {
      return;
    }
    const [endX, endY] = stroke.points[stroke.points.length - 1];
    const [x, y] = straighten(endX, endY);
    if (stroke.points.length === 2 && x === endX && y === endY) {
      return;
    }
    const { pressures } = stroke;
    const pressure =
      pressures.reduce((sum, value) => sum + value, 0) / pressures.length;
    api.mutateElement(stroke, {
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(x, y)],
      pressures: pressures.length ? [pressure, pressure] : [],
      width: Math.abs(x),
      height: Math.abs(y),
    });
  };

  const follow = () => {
    straightenStroke();
    frame = requestAnimationFrame(follow);
  };
  frame = requestAnimationFrame(follow);

  const stop = (event: PointerEvent) => {
    cancelAnimationFrame(frame);
    window.removeEventListener("pointerup", stop, true);
    window.removeEventListener("pointercancel", stop, true);
    // before the editor finishes the stroke and records it
    straightenStroke();
    // which adds the spot where the pen was lifted: that is the end, then
    const stroke = strokeOf();
    if (stroke) {
      const { offsetLeft, offsetTop, scrollX, scrollY, zoom } =
        api.getAppState();
      const [x, y] = stroke.points[stroke.points.length - 1];
      const at = {
        clientX: (stroke.x + x + scrollX) * zoom.value + offsetLeft,
        clientY: (stroke.y + y + scrollY) * zoom.value + offsetTop,
      };
      for (const [key, value] of Object.entries(at)) {
        Object.defineProperty(event, key, { value, configurable: true });
      }
    }
  };
  window.addEventListener("pointerup", stop, true);
  window.addEventListener("pointercancel", stop, true);
};
