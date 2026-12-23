/**
 * A pen tells where it is several times while the screen shows one picture,
 * and the editor takes the last of these places: quick curves get corners.
 * This puts the others into the stroke, where they make a difference.
 */
import { pointFrom } from "@excalidraw/math";

import type { ExcalidrawFreeDrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { LocalPoint } from "@excalidraw/math";

import { between } from "./between";

import type { Sample } from "./between";

/** a place this near to the line isn't missed, in screen pixels */
const OFF = 0.3;
/** points aren't further apart, where the pen told of places between */
const GAP = 4;
/** with that many points the ink needs little smoothing, which cuts curves */
const SMOOTHING = 0.1;

/** Keeps to a stroke that has just begun until the pen is lifted. */
export const keepAllPlaces = (
  api: ExcalidrawImperativeAPI,
  stroke: ExcalidrawFreeDrawElement,
  pointerId: number,
) => {
  const { id } = stroke;
  api.mutateElement(stroke, {
    strokeOptions: {
      variability: stroke.strokeOptions?.variability ?? "variable",
      streamline: SMOOTHING,
    },
  });
  let frame = 0;
  let waiting: Sample[] = [];
  /** the editor heard of the last move as it was */
  let whole = true;

  /** Before the editor adds the last place itself. */
  const addPlaces = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    const samples = waiting;
    waiting = [];
    const { newElement, zoom } = api.getAppState();
    // it may have become a shape meanwhile, or belong to two fingers
    if (samples.length < 2 || newElement?.id !== id) {
      return;
    }
    const drawn = newElement as ExcalidrawFreeDrawElement;
    const { points, pressures, simulatePressure } = drawn;
    const [x, y] = points[points.length - 1];
    const kept = between(
      [x, y, pressures[pressures.length - 1] ?? 0.5],
      samples.slice(0, -1),
      samples[samples.length - 1],
      OFF / zoom.value,
      GAP / zoom.value,
    );
    if (kept.length) {
      api.mutateElement(
        drawn,
        {
          points: [
            ...points,
            ...kept.map(([x, y]) => pointFrom<LocalPoint>(x, y)),
          ],
          pressures: simulatePressure
            ? pressures
            : [...pressures, ...kept.map(([, , pressure]) => pressure)],
        },
        // the editor paints once it has added the last one
        false,
      );
    }
  };

  const onMove = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) {
      return;
    }
    const wasWhole = whole;
    const places = event.getCoalescedEvents?.() ?? [];
    const last = places[places.length - 1] ?? event;
    // the pages keep strokes on the paper: they stop moves, or change them
    whole =
      !event.cancelBubble &&
      Math.abs(last.clientX - event.clientX) < 1 &&
      Math.abs(last.clientY - event.clientY) < 1;
    if (!whole) {
      waiting = [];
      return;
    }
    const { offsetLeft, offsetTop, scrollX, scrollY, zoom } = api.getAppState();
    for (const place of wasWhole && places.length ? places : [event]) {
      waiting.push([
        (place.clientX - offsetLeft) / zoom.value - scrollX - stroke.x,
        (place.clientY - offsetTop) / zoom.value - scrollY - stroke.y,
        place.pressure,
      ]);
    }
    frame ||= requestAnimationFrame(addPlaces);
  };

  const stop = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) {
      return;
    }
    addPlaces();
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerup", stop, true);
    window.removeEventListener("pointercancel", stop, true);
  };
  window.addEventListener("pointermove", onMove, true);
  window.addEventListener("pointerup", stop, true);
  window.addEventListener("pointercancel", stop, true);
};
