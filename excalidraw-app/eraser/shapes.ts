/**
 * Shapes, lines and arrows under the area eraser. An outline is cut, and its
 * pieces are lines; of what is filled an area is taken away, and what is left
 * is filled lines. All of them are ordinary elements that look and behave as
 * the shape did, and nothing is painted over.
 */
import { randomId, randomInteger, ROUNDNESS } from "@excalidraw/common";
import { newElementWith } from "@excalidraw/excalidraw";
import {
  getCornerRadius,
  getElementAbsoluteCoords,
  newLinearElement,
} from "@excalidraw/element";

import type {
  ElementsMap,
  ExcalidrawArrowElement,
  ExcalidrawElement,
  ExcalidrawLinearElement,
} from "@excalidraw/element/types";

import { isPart, withNames } from "../scenes/model";

import { areaIn, eraseFromArea } from "./area";
import { outlineOf } from "./outline";
import { eraseFromStroke } from "./split";

import type { Ink } from "../shapes/strokeParts";
import type { Spot } from "./split";

const TYPES = ["rectangle", "ellipse", "diamond", "line", "arrow"];

/** Drawn by hand and nobody else's: a control is no drawing. */
export const canBeCut = ({
  type,
  isDeleted,
  locked,
  customData,
}: ExcalidrawElement) =>
  !isDeleted &&
  !locked &&
  TYPES.includes(type) &&
  !customData?.control &&
  !customData?.controlShape;

type Piece = {
  points: Spot[];
  isClosed: boolean;
  isCurved: boolean;
  /** it has the first, or the last point of the line it is of */
  isFirst: boolean;
  isLast: boolean;
  /** how much of the whole it is, to share its mass */
  size: number;
};

const radiusOf = (element: ExcalidrawElement) => {
  const { type, width, height, roundness } = element;
  if (!roundness) {
    return 0;
  }
  return type === "diamond"
    ? (Math.hypot(width / 2, height / 2) *
        getCornerRadius(width / 2, element)) /
        (width / 2 || 1)
    : getCornerRadius(Math.min(width, height), element);
};

const lengthOf = (points: readonly Spot[]) =>
  points.reduce(
    (sum, [x, y], i) =>
      i ? sum + Math.hypot(x - points[i - 1][0], y - points[i - 1][1]) : 0,
    0,
  );

/** What is left of it, or null when the eraser missed it. */
const piecesOf = (
  element: ExcalidrawElement,
  elementsMap: ElementsMap,
  from: Spot,
  to: Spot,
  radius: number,
): Piece[] | null => {
  const [, , , , cx, cy] = getElementAbsoluteCoords(element, elementsMap);
  const outline = outlineOf(element, radiusOf(element), [cx, cy]);
  if (!outline) {
    return null;
  }
  const { points, isClosed, isCurved } = outline;
  // the ends of a line may be close and still not meet
  const isRing =
    isClosed && lengthOf([points[0], points[points.length - 1]] as any) < 1;
  const crumb = Math.max(2, element.strokeWidth);
  if (isClosed && element.backgroundColor !== "transparent") {
    const filled = points
      .filter((_, i) => element.type !== "ellipse" || !(i % 2))
      .map(([x, y]): Spot => [x, y]);
    return (
      eraseFromArea(filled, from, to, radius, crumb * crumb)?.map((piece) => ({
        points: [...piece, piece[0]],
        ...{ isClosed: true, isCurved: false, isFirst: false, isLast: false },
        size: areaIn(piece),
      })) ?? null
    );
  }
  // up to the edge of the line, not to its middle
  const reach = radius + element.strokeWidth / 2;
  const cut = eraseFromStroke(points, from, to, reach);
  if (!cut) {
    return null;
  }
  const end = points[points.length - 1][2];
  const starts = (piece: readonly Ink[]) => piece[0][2] < 1e-6;
  const stops = (piece: readonly Ink[]) =>
    piece[piece.length - 1][2] > end - 1e-6;
  const [first, last] = [cut[0], cut[cut.length - 1]];
  if (isRing && cut.length > 1 && starts(first) && stops(last)) {
    // where the drawing of a ring began is no end of it
    cut.splice(0, 1);
    cut[cut.length - 1] = [
      ...last,
      ...first.slice(1).map(([x, y, t]): Ink => [x, y, t + end]),
    ];
  }
  return cut.flatMap((piece) => {
    const own = piece
      .filter(
        ([, , t], i) =>
          !i || i === piece.length - 1 || Math.abs(t - Math.round(t)) < 1e-6,
      )
      .map(([x, y]): Spot => [x, y]);
    const size = lengthOf(own);
    return size > crumb
      ? [
          {
            ...{ points: own, isClosed: false, size },
            isCurved: isCurved && own.length > 2,
            isFirst: !isClosed && starts(piece),
            isLast: !isClosed && stops(piece),
          },
        ]
      : [];
  });
};

/** Its place and points as an element has them. */
const placeOf = (points: readonly Spot[]) => {
  const [x, y] = points[0];
  const [xs, ys] = [0, 1].map((axis) => points.map((point) => point[axis]));
  return {
    ...{ x, y, angle: 0 as ExcalidrawElement["angle"] },
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    points: points.map(([px, py]) => [
      px - x,
      py - y,
    ]) as unknown as ExcalidrawLinearElement["points"],
  };
};

/** Two halves of a thing weigh as much as it did. */
const shared = (
  customData: ExcalidrawElement["customData"],
  share: number,
): ExcalidrawElement["customData"] => {
  if (share === 1 || !customData) {
    return customData;
  }
  const part = (of: string, keys: readonly string[]) => {
    const data = customData[of];
    return data && typeof data === "object"
      ? {
          [of]: Object.fromEntries(
            Object.entries(data).map(([key, value]) => [
              key,
              keys.includes(key) && typeof value === "number"
                ? value * share
                : value,
            ]),
          ),
        }
      : {};
  };
  return {
    ...customData,
    ...part("physics", ["mass"]),
    ...part("heat", ["weight"]),
    ...part("vessel", ["volume"]),
  };
};

/** longer than high by this, a box is a floor: see physics/scene.ts */
const FLAT = 6;
/** Whether what is cut out of it still falls as it would. */
const isSolid = ({ type, width, height, customData }: ExcalidrawElement) =>
  customData?.solid === true ||
  (type !== "line" &&
    type !== "arrow" &&
    (customData?.physics?.behaves === "moves" ||
      Math.max(width, height) <= FLAT * Math.min(width, height)));

export type Cut = {
  /** what is left in its place, the first with its own id if it can */
  pieces: ExcalidrawElement[];
  /** others that knew it, as they are now */
  others: Map<string, ExcalidrawElement>;
};

export const cutShape = (
  element: ExcalidrawElement,
  elementsMap: ElementsMap,
  from: Spot,
  to: Spot,
  radius: number,
): Cut | null => {
  const left = piecesOf(element, elementsMap, from, to, radius);
  if (!left) {
    return null;
  }
  const isLine = element.type === "line" || element.type === "arrow";
  const all = left.reduce((sum, { size }) => sum + size, 0);
  const gone = newElementWith(element, { isDeleted: true });
  const made = left.map((piece, i): ExcalidrawElement => {
    const id = isLine && !i ? element.id : randomId();
    const own = shared(element.customData, piece.size / all);
    const look = {
      ...placeOf(piece.points),
      customData:
        own || (piece.isClosed && !isLine)
          ? {
              ...own,
              // each is a part of the scene for itself
              ...(isPart(element) && { scenePart: id }),
              ...(piece.isClosed && isSolid(element) && { solid: true }),
            }
          : own,
      roundness: piece.isCurved
        ? { type: ROUNDNESS.PROPORTIONAL_RADIUS }
        : null,
    };
    if (!isLine) {
      const made = newLinearElement({
        ...{ strokeColor: element.strokeColor, link: element.link },
        ...{ backgroundColor: element.backgroundColor },
        ...{ fillStyle: element.fillStyle, opacity: element.opacity },
        ...{ strokeWidth: element.strokeWidth, roughness: element.roughness },
        ...{ strokeStyle: element.strokeStyle, groupIds: element.groupIds },
        frameId: element.frameId,
        ...{ type: "line", polygon: piece.isClosed, ...look },
      });
      return { ...made, id };
    }
    const line = element as ExcalidrawLinearElement;
    const props = {
      ...look,
      startBinding: piece.isFirst ? line.startBinding : null,
      endBinding: piece.isLast ? line.endBinding : null,
      startArrowhead: piece.isFirst ? line.startArrowhead : null,
      endArrowhead: piece.isLast ? line.endArrowhead : null,
      ...(line.type === "line"
        ? { polygon: piece.isClosed }
        : { elbowed: false, fixedSegments: null }),
    };
    return i
      ? ({
          ...line,
          ...props,
          ...{ id, index: null, boundElements: null },
          ...{ seed: randomInteger(), version: 1 },
          versionNonce: randomInteger(),
        } as unknown as ExcalidrawElement)
      : newElementWith(line, props as Partial<ExcalidrawLinearElement>);
  });

  const others = new Map<string, ExcalidrawElement>();
  if (isLine) {
    const { startBinding, endBinding } = element as ExcalidrawArrowElement;
    for (const binding of [startBinding, endBinding]) {
      const other = binding && elementsMap.get(binding.elementId);
      if (!other) {
        continue;
      }
      // it is told which of the pieces is at it now
      const now = made.filter(
        (piece) =>
          (piece as ExcalidrawArrowElement).startBinding?.elementId ===
            other.id ||
          (piece as ExcalidrawArrowElement).endBinding?.elementId === other.id,
      );
      others.set(
        other.id,
        newElementWith(other, {
          boundElements: [
            ...(other.boundElements ?? []).filter(
              ({ id }) => id !== element.id,
            ),
            ...now.map(({ id }) => ({ id, type: "arrow" as const })),
          ],
        }),
      );
    }
  } else {
    // nothing can be bound to a line, but what was said of it still counts
    const heir = made[0]?.id;
    const names = new Map(heir ? [[element.id, heir]] : []);
    for (const other of elementsMap.values()) {
      if (other.id === element.id || other.isDeleted) {
        continue;
      }
      const change: Record<string, unknown> = {};
      if (other.type === "arrow") {
        for (const end of ["startBinding", "endBinding"] as const) {
          if (other[end]?.elementId === element.id) {
            change[end] = null;
          }
        }
      }
      if (other.type === "text" && other.containerId === element.id) {
        change.containerId = null;
      }
      const { customData } = other;
      const said = customData && heir ? withNames(customData, names) : null;
      if (said && JSON.stringify(said) !== JSON.stringify(customData)) {
        change.customData = said;
      }
      if (Object.keys(change).length) {
        others.set(other.id, newElementWith(other, change));
      }
    }
  }
  if (isLine && !made.length) {
    // what was written on it stays, as that of a shape does
    for (const { id } of element.boundElements ?? []) {
      const text = elementsMap.get(id);
      if (text?.type === "text" && text.containerId === element.id) {
        others.set(id, newElementWith(text, { containerId: null }));
      }
    }
  }
  return {
    pieces: isLine && made.length ? made : [gone, ...made],
    others,
  };
};
