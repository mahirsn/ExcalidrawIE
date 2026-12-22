/**
 * Holding the pen still at the end of a stroke turns it into the shape it
 * was meant as, with the pen's colour and width. Moving on before letting go
 * sizes it. The result is an ordinary Excalidraw shape.
 */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import {
  newArrowElement,
  newElement,
  newLinearElement,
} from "@excalidraw/element";
import { pointFrom } from "@excalidraw/math";
import { useEffect } from "react";

import type {
  ExcalidrawElement,
  ExcalidrawFreeDrawElement,
} from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { LocalPoint } from "@excalidraw/math";

import { recognizeStroke } from "./recognize";

import type { Point, Shape } from "./recognize";

/** how long the pen has to rest */
const HOLD = 500;
/** a resting hand moves this much, in screen pixels */
const STILL = 5;
/** smaller strokes are writing, in screen pixels */
const SMALLEST = 28;
/** lifting the pen moves it a little: that isn't sizing yet */
const SIZING = 14;

const toLocal = (points: readonly Point[]) => {
  const [[x, y]] = points;
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  return {
    x,
    y,
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    points: points.map((point) =>
      pointFrom<LocalPoint>(point[0] - x, point[1] - y),
    ),
  };
};

/** Where a shape goes, for its element. */
const placeOf = (shape: Shape) => {
  if (shape.type === "rectangle" || shape.type === "ellipse") {
    const { width, height, angle } = shape;
    return {
      x: shape.x - width / 2,
      y: shape.y - height / 2,
      width,
      height,
      angle: ((angle + Math.PI * 2) %
        (Math.PI * 2)) as ExcalidrawElement["angle"],
    };
  }
  return toLocal(
    shape.type === "polygon"
      ? [...shape.points, shape.points[0]]
      : shape.points,
  );
};

/** How thick the pen's ink is: the editor's numbers (element/src/shape.ts). */
const inkWidth = ({
  strokeWidth,
  strokeOptions,
  pressures,
}: ExcalidrawFreeDrawElement) => {
  if (strokeOptions?.variability === "constant") {
    return strokeWidth * 2 * 1.4;
  }
  const pressure = pressures.length
    ? pressures.reduce((sum, value) => sum + value, 0) / pressures.length
    : 0.5;
  const share = Math.sin(((0.5 - 0.6 * (0.5 - pressure)) * Math.PI) / 2);
  return strokeWidth * 2 * 4.25 * share;
};

const toElement = (
  shape: Shape,
  stroke: ExcalidrawFreeDrawElement,
  {
    currentItemEndArrowhead,
  }: ReturnType<ExcalidrawImperativeAPI["getAppState"]>,
) => {
  const base = {
    ...placeOf(shape),
    strokeColor: stroke.strokeColor,
    backgroundColor: stroke.backgroundColor,
    fillStyle: stroke.fillStyle,
    opacity: stroke.opacity,
    strokeWidth: inkWidth(stroke),
    strokeStyle: "solid",
    roughness: 0,
    roundness: null,
    frameId: stroke.frameId,
    groupIds: stroke.groupIds,
  } as const;
  switch (shape.type) {
    case "rectangle":
    case "ellipse":
      return newElement({ type: shape.type, ...base });
    case "arrow":
      return newArrowElement({
        type: "arrow",
        endArrowhead: currentItemEndArrowhead ?? "arrow",
        ...base,
      });
    default:
      return newLinearElement({
        type: "line",
        polygon: shape.type === "polygon",
        ...base,
      });
  }
};

/** The shape as the pen that made it is moved from one place to another. */
const resize = (shape: Shape, from: Point, to: Point): Shape => {
  if (shape.type === "line" || shape.type === "arrow") {
    const [start, end] = shape.points;
    const moved = [end[0] + to[0] - from[0], end[1] + to[1] - from[1]] as const;
    return { type: shape.type, points: [start, moved] };
  }
  const corners = shape.type === "polygon" ? shape.points : [];
  const middle: Point =
    shape.type === "polygon"
      ? [
          corners.reduce((sum, [x]) => sum + x, 0) / corners.length,
          corners.reduce((sum, [, y]) => sum + y, 0) / corners.length,
        ]
      : [shape.x, shape.y];
  const reach = ([x, y]: Point) => Math.hypot(x - middle[0], y - middle[1]);
  const scale = Math.max(0.1, reach(to) / Math.max(reach(from), 1));
  return shape.type === "polygon"
    ? {
        type: "polygon",
        points: corners.map(
          ([x, y]): Point => [
            middle[0] + (x - middle[0]) * scale,
            middle[1] + (y - middle[1]) * scale,
          ],
        ),
      }
    : { ...shape, width: shape.width * scale, height: shape.height * scale };
};

const watchStrokes = (api: ExcalidrawImperativeAPI) => {
  let stop: (() => void) | null = null;
  /** the last press: the editor doesn't tell which pointer it reports */
  let press: PointerEvent | null = null;

  const onPointerDown = (event: PointerEvent) => {
    // a second finger moves the canvas
    stop?.();
    press = event;
  };
  window.addEventListener("pointerdown", onPointerDown, true);

  const watch = (id: string, { pointerId, clientX, clientY }: PointerEvent) => {
    let rest = { x: clientX, y: clientY };
    let timer = 0;
    let made: {
      id: string;
      shape: Shape;
      from: Point;
      sizing: boolean;
    } | null = null;

    const toScene = ({ x, y }: { x: number; y: number }): Point => {
      const state = api.getAppState();
      return [
        (x - state.offsetLeft) / state.zoom.value - state.scrollX,
        (y - state.offsetTop) / state.zoom.value - state.scrollY,
      ];
    };

    const make = () => {
      const state = api.getAppState();
      const stroke = api
        .getSceneElements()
        .find(
          (el): el is typeof el & ExcalidrawFreeDrawElement => el.id === id,
        );
      if (
        !stroke ||
        state.newElement?.id !== id ||
        Math.max(stroke.width, stroke.height) * state.zoom.value < SMALLEST
      ) {
        return;
      }
      const shape = recognizeStroke(
        stroke.points.map(([x, y]): Point => [stroke.x + x, stroke.y + y]),
      );
      if (!shape) {
        return;
      }
      const element = toElement(shape, stroke, state);
      made = { id: element.id, shape, from: toScene(rest), sizing: false };
      api.updateScene({
        // deleted, not left out: others in the room have seen the stroke
        elements: api
          .getSceneElementsIncludingDeleted()
          .flatMap((el) =>
            el.id === id
              ? [newElementWith(el, { isDeleted: true }), element]
              : [el],
          ),
        // the editor has nothing to go on drawing
        appState: { newElement: null },
        captureUpdate: CaptureUpdateAction.EVENTUALLY,
      });
    };

    const waitForRest = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(make, HOLD);
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) {
        return;
      }
      const at = { x: event.clientX, y: event.clientY };
      const moved = Math.hypot(at.x - rest.x, at.y - rest.y);
      if (!made) {
        if (moved > STILL) {
          rest = at;
          waitForRest();
        }
        return;
      }
      if (!made.sizing && moved < SIZING) {
        return;
      }
      if (!made.sizing) {
        made.sizing = true;
        made.from = toScene(at);
      }
      const element = api
        .getSceneElementsMapIncludingDeleted()
        .get(made.id as any);
      if (element && !element.isDeleted) {
        api.mutateElement(
          element,
          placeOf(resize(made.shape, made.from, toScene(at))),
        );
      }
    };

    const onUp = (event: PointerEvent) => {
      if (event.pointerId === pointerId) {
        stop?.();
      }
    };

    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
    stop = () => {
      stop = null;
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      if (made) {
        // one step to undo
        api.updateScene({ captureUpdate: CaptureUpdateAction.IMMEDIATELY });
      }
    };
  };

  const unsubscribe = api.onPointerDown((tool) => {
    if (tool.type !== "freedraw" || !press) {
      return;
    }
    const stroke = api
      .getSceneElements()
      .findLast((el) => el.type === "freedraw") as
      | ExcalidrawFreeDrawElement
      | undefined;
    // one that has just begun, not one from before (e.g. panning)
    if (stroke?.points.length === 1) {
      watch(stroke.id, press);
    }
  });

  return () => {
    unsubscribe();
    stop?.();
    window.removeEventListener("pointerdown", onPointerDown, true);
  };
};

export const Shapes = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => {
  useEffect(
    () => (excalidrawAPI ? watchStrokes(excalidrawAPI) : undefined),
    [excalidrawAPI],
  );
  return null;
};
