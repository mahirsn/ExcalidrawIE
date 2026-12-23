/**
 * Dashed and dotted ink: when the pen is lifted, its stroke is cut into
 * pieces that belong together. Each is an ordinary stroke.
 */
import { randomId } from "@excalidraw/common";
import { newFreeDrawElement } from "@excalidraw/element";
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";

import type {
  ExcalidrawElement,
  ExcalidrawFreeDrawElement,
} from "@excalidraw/element/types";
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

type Piece = ExcalidrawFreeDrawElement & {
  customData: { mmsDash: [dash: Dash, place: number] };
};

const isPiece = (element: ExcalidrawElement): element is Piece =>
  element.type === "freedraw" &&
  !element.isDeleted &&
  element.groupIds.length > 0 &&
  Array.isArray(element.customData?.mmsDash);

const distance = (a: Ink, b: Ink) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Where the pen went between two pieces: on in the way of both. */
const bridge = (before: readonly Ink[], after: readonly Ink[]): Ink[] => {
  const [from, to] = [before.at(-1)!, after[0]];
  const length = distance(from, to);
  const way = (a: Ink | undefined, b: Ink | undefined) => {
    const size = a && b ? distance(a, b) : 0;
    return size
      ? [((b![0] - a![0]) / size) * length, ((b![1] - a![1]) / size) * length]
      : [to[0] - from[0], to[1] - from[1]];
  };
  const out = way(before.at(-2), from);
  const into = way(to, after[1]);
  return [0.25, 0.5, 0.75].map((t): Ink => {
    const [a, b] = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t];
    const [c, d] = [3 * t ** 2 - 2 * t ** 3, t ** 3 - t ** 2];
    return [
      a * from[0] + b * out[0] + c * to[0] + d * into[0],
      a * from[1] + b * out[1] + c * to[1] + d * into[1],
      from[2] + (to[2] - from[2]) * t,
    ];
  });
};

/** The strokes that were cut, without what was erased since. */
export const joinDashes = (
  pieces: readonly { place: number; ink: readonly Ink[] }[],
): Ink[][] => {
  const gaps = pieces
    .slice(1)
    .map(({ ink }, i) => distance(pieces[i].ink.at(-1)!, ink[0]))
    .sort((a, b) => a - b);
  // the drawing may have been made larger or smaller, gaps and all
  const widest = (gaps[Math.floor(gaps.length / 2)] ?? 0) * 1.5;
  const strokes: Ink[][] = [];
  pieces.forEach(({ place, ink }, i) => {
    const before = pieces[i - 1];
    const stroke = strokes.at(-1);
    if (
      stroke &&
      place === before.place + 1 &&
      distance(before.ink.at(-1)!, ink[0]) <= widest
    ) {
      stroke.push(...bridge(before.ink, ink), ...ink);
    } else {
      strokes.push([...ink]);
    }
  });
  return strokes;
};

/** A dash at both ends: cut again and again, it gets no shorter. */
export const fitDashes = (ink: readonly Ink[], on: number, off: number) => {
  const length = ink
    .slice(1)
    .reduce((sum, point, i) => sum + distance(ink[i], point), 0);
  const gaps = Math.max(0, Math.round((length - on) / (on + off)));
  const fit = length / (gaps * (on + off) + on);
  return gaps ? cutDashes(ink, on * fit, off * fit) : [[...ink]];
};

/**
 * Cuts dashed strokes again for how thick they are now, those of `ids`.
 * Returns the elements with the new pieces, and which are for which.
 */
export const cutAgain = (
  elements: readonly ExcalidrawElement[],
  ids: ReadonlySet<string>,
) => {
  const groups = new Map<string, Piece[]>();
  for (const element of elements) {
    if (isPiece(element)) {
      const [group] = element.groupIds;
      groups.set(group, [...(groups.get(group) ?? []), element]);
    }
  }
  /** by the piece in whose place they are */
  const made = new Map<string, ExcalidrawElement[]>();
  const gone = new Set<string>();
  for (const pieces of groups.values()) {
    const [first] = pieces;
    if (pieces.length < 2 || !pieces.every(({ id }) => ids.has(id))) {
      continue;
    }
    const [dash] = first.customData.mmsDash;
    const [on, off] = lengthsOf(dash, first);
    const strokes = joinDashes(
      pieces
        .map((piece) => ({
          place: piece.customData.mmsDash[1],
          ink: inkOf(piece),
        }))
        .sort((a, b) => a.place - b.place),
    ).map((ink) => fitDashes(ink, on, off));
    if (strokes.flat().length > MOST) {
      continue;
    }
    const pressed = first.pressures.length > 0;
    let place = 0;
    made.set(
      first.id,
      strokes.flatMap((cut) => {
        place++; // not next to the stroke before
        return cut.map((ink) => ({
          ...newFreeDrawElement({
            ...first,
            ...shapeOf(ink, pressed),
            boundElements: null,
          }),
          id: randomId(),
          index: null,
          groupIds: first.groupIds,
          customData: { ...first.customData, mmsDash: [dash, place++] },
        }));
      }),
    );
    pieces.forEach(({ id }) => gone.add(id));
  }
  return {
    elements: elements.flatMap((element) =>
      gone.has(element.id)
        ? [
            newElementWith(element, { isDeleted: true }),
            ...(made.get(element.id) ?? []),
          ]
        : [element],
    ),
    gone,
    made: [...made.values()].flat().map(({ id }) => id),
  };
};

/** Dashes a stroke that has just begun, once the pen is lifted. */
export const dashLater = (
  api: ExcalidrawImperativeAPI,
  id: string,
  dash: Dash,
  container: HTMLElement | null,
  pointerId: number,
) => {
  const endPreview =
    container &&
    previewDashes(api, container, id, (stroke) => lengthsOf(dash, stroke));
  const stop = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) {
      return;
    }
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
              ...pieces.map((piece, i) => ({
                ...newFreeDrawElement({
                  ...stroke,
                  ...shapeOf(piece, pressed),
                  boundElements: null,
                }),
                id: randomId(),
                index: null,
                groupIds: [group, ...stroke.groupIds],
                customData: { ...stroke.customData, mmsDash: [dash, i] },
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
