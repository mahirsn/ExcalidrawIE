/**
 * How controls are seen: as shapes of the drawing while nothing happens, and
 * painted alike on the canvas of a scene that is in use.
 */
import {
  newElement,
  newLinearElement,
  newTextElement,
} from "@excalidraw/element";
import {
  applyDarkModeFilter,
  FONT_FAMILY,
  newElementWith,
  ROUNDNESS,
} from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { drawnKey as keyOf, layOut, readControl } from "./controls";

import type { Control } from "./controls";
import type { Shape, XY } from "./shapes";

/** Of the box of a control: a large one is no rounder than a small one. */
export const CORNERS = { type: ROUNDNESS.ADAPTIVE_RADIUS, value: 12 };

const FONT = "Excalifont, Xiaolai, Assistant, sans-serif";
const randomId = () => Math.random().toString(36).slice(2, 12);

const plain = {
  strokeStyle: "solid",
  fillStyle: "solid",
  roughness: 0,
  angle: 0 as any,
  locked: false,
} as const;

const lookOf = ({ stroke, fill, thick, opacity }: Shape) => ({
  strokeColor: stroke ?? "transparent",
  backgroundColor: fill ?? "transparent",
  strokeWidth: thick || 1,
  opacity: opacity ?? 100,
});

/** An element like a shape; it lies where the shape does. */
const elementOf = (
  shape: Shape,
  shared: {
    groupIds: readonly string[];
    frameId: string | null;
  },
): ExcalidrawElement => {
  const base = { ...plain, ...lookOf(shape), ...shared };
  switch (shape.kind) {
    case "box":
      return newElement({
        ...base,
        type: "rectangle",
        x: shape.x,
        y: shape.y,
        width: shape.width,
        height: shape.height,
        roundness: shape.round ? CORNERS : null,
      });
    case "circle":
      return newElement({
        ...base,
        type: "ellipse",
        x: shape.x - shape.r,
        y: shape.y - shape.r,
        width: 2 * shape.r,
        height: 2 * shape.r,
        roundness: null,
      });
    case "line": {
      const [[x, y]] = shape.points;
      const points = shape.points.map(([px, py]) => [px - x, py - y]);
      const xs = points.map((point) => point[0]);
      const ys = points.map((point) => point[1]);
      return newLinearElement({
        ...base,
        type: "line",
        x,
        y,
        width: Math.max(...xs) - Math.min(...xs),
        height: Math.max(...ys) - Math.min(...ys),
        points: points as any,
        roundness: null,
        strokeStyle: shape.dashed ? "dashed" : "solid",
      });
    }
    case "text":
      return newTextElement({
        ...base,
        x: shape.x,
        y: shape.y,
        text: shape.text,
        fontSize: shape.size,
        fontFamily: FONT_FAMILY.Excalifont,
        textAlign: shape.align,
        verticalAlign: "middle",
      });
  }
};

const nowAtRest = (control: Control) => ({
  value:
    control.kind === "stopwatch"
      ? 0
      : control.bindings.some(({ way }) => way === "read") || control.formula
      ? null
      : control.value,
  valueY: control.valueY,
});

const isShape = ({ customData }: ExcalidrawElement) =>
  customData?.controlShape === true;
export const isOfControl = (element: ExcalidrawElement) =>
  isShape(element) || readControl(element.customData) !== null;

/** All a control is drawn with, its box first. */
export const drawnWith = (
  elements: readonly ExcalidrawElement[],
  box: ExcalidrawElement,
) => [
  box,
  ...elements.filter(
    (element) =>
      !element.isDeleted &&
      isShape(element) &&
      !!box.groupIds[0] &&
      element.groupIds[0] === box.groupIds[0],
  ),
];

/**
 * Draws those controls whose shapes don't show what they are: new ones,
 * changed ones, and those that somebody made larger. Null when all is right.
 */
export const drawControls = (
  elements: readonly ExcalidrawElement[],
): ExcalidrawElement[] | null => {
  const stale = new Map<string, ExcalidrawElement[]>();
  const gone = new Set<string>();
  for (const box of elements) {
    const control = box.isDeleted ? null : readControl(box.customData);
    if (
      !control ||
      (box.angle === 0 && box.customData!.drawn === keyOf(box, control))
    ) {
      continue;
    }
    const groupIds = box.groupIds.length ? box.groupIds : [randomId()];
    const shared = { groupIds, frameId: box.frameId };
    const [own, ...shapes] = layOut(control, box, nowAtRest(control));
    const old = drawnWith(elements, box).slice(1);
    old.forEach(({ id }) => gone.add(id));
    stale.set(box.id, [
      newElementWith(box, {
        ...plain,
        ...lookOf(own),
        groupIds,
        roundness: CORNERS,
        customData: { ...box.customData, drawn: keyOf(box, control) },
      } as any),
      ...shapes.map((shape, i) => {
        const made = elementOf(shape, shared);
        // the same ones as before, as far as there are: less to send
        const before = old[i]?.type === made.type ? old[i] : null;
        const {
          id,
          version,
          versionNonce,
          updated,
          index,
          seed,
          created,
          ...values
        } = made as any;
        const customData = {
          controlShape: true,
          ...(box.customData?.scenePart && {
            scenePart: before?.id ?? made.id,
          }),
        };
        if (before) {
          gone.delete(before.id);
          return newElementWith(before, { ...values, customData });
        }
        return { ...made, customData } as ExcalidrawElement;
      }),
    ]);
  }
  if (!stale.size) {
    return null;
  }
  const put = new Set([...stale.values()].flat().map(({ id }) => id));
  return elements.flatMap((element) =>
    stale.has(element.id)
      ? stale.get(element.id)!
      : put.has(element.id)
      ? []
      : gone.has(element.id)
      ? newElementWith(element, { isDeleted: true })
      : element,
  );
};

// ---- on a canvas ----

export const paintShapes = (
  painter: CanvasRenderingContext2D,
  shapes: readonly Shape[],
  isDark: boolean,
) => {
  const seen = (color: string) =>
    isDark && color !== "transparent" ? applyDarkModeFilter(color) : color;
  painter.save();
  painter.lineCap = "round";
  painter.lineJoin = "round";
  painter.textBaseline = "middle";
  for (const shape of shapes) {
    const { stroke, fill, thick = 1, opacity = 100 } = shape;
    painter.globalAlpha = opacity / 100;
    painter.lineWidth = thick;
    painter.setLineDash([]);
    if (shape.kind === "text") {
      painter.font = `${shape.size}px ${FONT}`;
      painter.textAlign = shape.align;
      painter.fillStyle = seen(stroke ?? "#1e1e1e");
      painter.fillText(shape.text, shape.x, shape.y);
      continue;
    }
    painter.beginPath();
    if (shape.kind === "box") {
      const { x, y, width, height } = shape;
      // as the editor rounds them
      const round = shape.round
        ? Math.min(CORNERS.value, Math.min(width, height) / 4)
        : 0;
      painter.roundRect?.(x, y, width, height, round);
    } else if (shape.kind === "circle") {
      painter.arc(shape.x, shape.y, shape.r, 0, 2 * Math.PI);
    } else {
      if (shape.dashed) {
        painter.setLineDash([4 * thick, 4 * thick]);
      }
      shape.points.forEach(([x, y]) => painter.lineTo(x, y));
    }
    if (fill && fill !== "transparent" && shape.kind !== "line") {
      painter.fillStyle = seen(fill);
      painter.fill();
    }
    if (stroke && thick) {
      painter.strokeStyle = seen(stroke);
      painter.stroke();
    }
    if (shape.kind === "line" && shape.arrow) {
      const [[ax, ay], [bx, by]] = shape.points.slice(-2);
      paintHead(painter, [ax, ay], [bx, by], thick * 4);
    }
  }
  painter.restore();
};

const paintHead = (
  painter: CanvasRenderingContext2D,
  [ax, ay]: XY,
  [bx, by]: XY,
  size: number,
) => {
  const long = Math.hypot(bx - ax, by - ay);
  if (!long) {
    return;
  }
  const tip = Math.min(size, long / 2) / long;
  const [dx, dy] = [(bx - ax) * tip, (by - ay) * tip];
  painter.setLineDash([]);
  painter.beginPath();
  painter.moveTo(bx - dx + dy * 0.6, by - dy - dx * 0.6);
  painter.lineTo(bx, by);
  painter.lineTo(bx - dx - dy * 0.6, by - dy + dx * 0.6);
  painter.stroke();
};
