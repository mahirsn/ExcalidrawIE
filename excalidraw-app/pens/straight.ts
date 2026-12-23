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

/** Where the pen is on the screen, as an event tells it. */
type Spot = { clientX: number; clientY: number };

/**
 * Keeps a stroke that has just begun straight until the pen is lifted.
 *
 * The editor adds the places of the pen itself: once for each picture, and
 * when the pen is lifted both the move it still held back and the lift. So
 * every event says where the straight line ends instead of where the pen is,
 * and the last two are made to say the same: the line has no other end.
 */
export const keepStraight = (
  api: ExcalidrawImperativeAPI,
  id: string,
  pointerId: number,
  /**
   * When it follows a line of text, which is level: how far its round end
   * reaches, so that it ends where the pen is.
   */
  getEnd: () => number | null = () => null,
) => {
  let frame = 0;
  /** where the pen really was last */
  let pen: Spot | null = null;
  let lastMove: PointerEvent | null = null;
  const pressed: number[] = [];

  const strokeOf = () => {
    const stroke = api.getSceneElementsMapIncludingDeleted().get(id as any) as
      | ExcalidrawFreeDrawElement
      | undefined;
    return stroke && !stroke.isDeleted ? stroke : null;
  };

  /** As the editor reckons, so that it finds the very same place. */
  const toStroke = (
    { clientX, clientY }: Spot,
    { x, y }: ExcalidrawFreeDrawElement,
  ): [number, number] => {
    const { offsetLeft, offsetTop, scrollX, scrollY, zoom } = api.getAppState();
    return [
      (clientX - offsetLeft) / zoom.value - scrollX - x,
      (clientY - offsetTop) / zoom.value - scrollY - y,
    ];
  };
  const toScreen = (
    [x, y]: readonly [number, number],
    stroke: ExcalidrawFreeDrawElement,
  ): Spot => {
    const { offsetLeft, offsetTop, scrollX, scrollY, zoom } = api.getAppState();
    return {
      clientX: (stroke.x + x + scrollX) * zoom.value + offsetLeft,
      clientY: (stroke.y + y + scrollY) * zoom.value + offsetTop,
    };
  };

  /** Where the line ends while the pen is there: nothing else says it. */
  const endOf = (stroke: ExcalidrawFreeDrawElement, at: Spot) => {
    const [x, y] = toStroke(at, stroke);
    const end = getEnd();
    return end === null
      ? straighten(x, y)
      : ([Math.sign(x) * Math.max(1, Math.abs(x) - end), 0] as [
          number,
          number,
        ]);
  };

  /** The usual one: a pen is light when it lands and before it is lifted. */
  const pressureOf = ({ pressures }: ExcalidrawFreeDrawElement) => {
    const all = [pressures[0] ?? 0, ...pressed].sort((a, b) => a - b);
    return all[Math.floor(all.length / 2)];
  };

  const lineTo = (stroke: ExcalidrawFreeDrawElement, x: number, y: number) => {
    const { points, simulatePressure } = stroke;
    if (points.length === 2 && points[1][0] === x && points[1][1] === y) {
      return;
    }
    const pressure = pressureOf(stroke);
    api.mutateElement(stroke, {
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(x, y)],
      pressures: simulatePressure ? [] : [pressure, pressure],
      width: Math.abs(x),
      height: Math.abs(y),
    });
  };

  const say = (event: PointerEvent, values: Spot & { pressure?: number }) => {
    for (const [key, value] of Object.entries(values)) {
      Object.defineProperty(event, key, { value, configurable: true });
    }
  };

  const onMove = (event: PointerEvent) => {
    const stroke = strokeOf();
    if (event.pointerId !== pointerId || !stroke) {
      return;
    }
    pen = { clientX: event.clientX, clientY: event.clientY };
    lastMove = event;
    pressed.push(event.pressure);
    say(event, toScreen(endOf(stroke, pen), stroke));
  };

  const follow = () => {
    const stroke = strokeOf();
    if (!stroke || api.getAppState().newElement?.id !== id) {
      // it was ended without a lift: by a second finger, or deleted
      stop();
      return;
    }
    if (pen && stroke.points.length > 1) {
      lineTo(stroke, ...endOf(stroke, pen));
    }
    frame = requestAnimationFrame(follow);
  };

  const onUp = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) {
      return;
    }
    stop();
    const stroke = strokeOf();
    // what was cancelled doesn't tell where
    const at = event.type === "pointerup" ? event : pen;
    if (!stroke || !at) {
      return;
    }
    const wanted = endOf(stroke, at);
    if (!wanted[0] && !wanted[1]) {
      // a dot
      return;
    }
    const screen = toScreen(wanted, stroke);
    // before the editor finishes the stroke and records it
    lineTo(stroke, ...toStroke(screen, stroke));
    const last = { ...screen, pressure: pressureOf(stroke) };
    say(event, last);
    if (lastMove) {
      say(lastMove, last);
    }
  };

  const stop = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointercancel", onUp, true);
  };

  frame = requestAnimationFrame(follow);
  window.addEventListener("pointermove", onMove, true);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("pointercancel", onUp, true);
};
