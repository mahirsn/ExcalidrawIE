/**
 * The area eraser on the canvas: takes the presses that erase before the
 * editor hears of them, and cuts the strokes it goes over. A press is one
 * step to undo. Shapes, text and pictures aren't ink and stay.
 */
import { randomId } from "@excalidraw/common";
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { newFreeDrawElement } from "@excalidraw/element";
import { pointFrom, pointRotateRads } from "@excalidraw/math";

import type {
  ExcalidrawElement,
  ExcalidrawFreeDrawElement,
} from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { GlobalPoint, LocalPoint } from "@excalidraw/math";

import { isErasingPress } from "../penButton";
import { isHighlighter } from "../pens/pens";
import { inkWidth } from "../shapes/ink";

import { eraseFromStroke } from "./split";
import { ERASER_SIZES } from "./state";

import type { Ink, Spot } from "./split";
import type { EraserState } from "./state";

/** how near a whole stroke has to be touched, in screen pixels */
const WHOLE_SIZE = 12;

const isInk = (
  element: ExcalidrawElement,
): element is ExcalidrawFreeDrawElement =>
  element.type === "freedraw" && !element.isDeleted && !element.locked;

/** The points of a stroke where they are on the canvas. */
const inkOf = (stroke: ExcalidrawFreeDrawElement): Ink[] => {
  const { x, y, angle, points, pressures } = stroke;
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const [left, top] = [xs, ys].map((all) =>
    all.reduce((a, b) => Math.min(a, b), Infinity),
  );
  const center = pointFrom<GlobalPoint>(
    x + left + stroke.width / 2,
    y + top + stroke.height / 2,
  );
  return points.map((point, i) => {
    let at = pointFrom<GlobalPoint>(x + point[0], y + point[1]);
    if (angle) {
      at = pointRotateRads(at, center, angle);
    }
    return [at[0], at[1], pressures[i] ?? 0.5];
  });
};

const shapeOf = (ink: readonly Ink[], pressed: boolean) => {
  const [[x, y]] = ink;
  let [x1, y1, x2, y2] = [x, y, x, y];
  for (const [px, py] of ink) {
    [x1, y1] = [Math.min(x1, px), Math.min(y1, py)];
    [x2, y2] = [Math.max(x2, px), Math.max(y2, py)];
  }
  return {
    x,
    y,
    width: x2 - x1,
    height: y2 - y1,
    angle: 0 as ExcalidrawElement["angle"],
    points: ink.map(([px, py]) => pointFrom<LocalPoint>(px - x, py - y)),
    pressures: pressed ? ink.map(([, , pressure]) => pressure) : [],
  };
};

/** The drawing after the eraser went from one spot to another, or null. */
const eraseAlong = (
  elements: readonly ExcalidrawElement[],
  from: Spot,
  to: Spot,
  radius: number,
  { kind, highlighterOnly }: EraserState,
  onNew: (id: string) => void,
) => {
  const [x1, x2] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])];
  const [y1, y2] = [Math.min(from[1], to[1]), Math.max(from[1], to[1])];
  let changed = false;
  const next = elements.flatMap((element): ExcalidrawElement[] => {
    if (!isInk(element) || (highlighterOnly && !isHighlighter(element))) {
      return [element];
    }
    // up to the edge of the ink, not to its middle
    const reach = radius + inkWidth(element) / 2;
    // however the stroke is turned, and wherever its first point is
    const size = Math.hypot(element.width, element.height) + reach;
    if (
      element.x + size < x1 ||
      element.x - size > x2 ||
      element.y + size < y1 ||
      element.y - size > y2
    ) {
      return [element];
    }
    const pieces = eraseFromStroke(
      inkOf(element),
      from,
      to,
      reach,
      Math.max(1, inkWidth(element) / 4),
    );
    if (!pieces) {
      return [element];
    }
    changed = true;
    if (!pieces.length || kind === "whole") {
      return [newElementWith(element, { isDeleted: true })];
    }
    const pressed = element.pressures.length > 0;
    return pieces.map((piece, i) => {
      if (!i) {
        return newElementWith(element, shapeOf(piece, pressed));
      }
      const rest = newFreeDrawElement({
        ...element,
        ...shapeOf(piece, pressed),
        boundElements: null,
      });
      const added = { ...rest, id: randomId(), index: null };
      onNew(added.id);
      return added;
    });
  });
  return changed ? next : null;
};

/** The ring that shows how much is erased. */
const createRing = () => {
  const ring = document.createElement("div");
  ring.className = "mms-eraser-ring";
  return {
    show: ({ clientX, clientY }: PointerEvent, size: number) => {
      if (!ring.isConnected) {
        document.body.append(ring);
      }
      ring.style.width = ring.style.height = `${size}px`;
      ring.style.transform = `translate(${clientX - size / 2}px, ${
        clientY - size / 2
      }px)`;
    },
    hide: () => ring.remove(),
  };
};

export const handleEraser = (
  api: ExcalidrawImperativeAPI,
  getState: () => EraserState,
) => {
  const ring = createRing();
  /** presses given back to the editor */
  const returned = new WeakSet<Event>();
  let holdingSpace = false;
  let erasing: {
    down: PointerEvent;
    size: number;
    state: EraserState;
    /** the spots since the last frame */
    track: Spot[];
    frame: number;
    before: Map<string, ExcalidrawElement>;
    added: Set<string>;
  } | null = null;

  const toScene = (event: PointerEvent): Spot => {
    const { offsetLeft, offsetTop, scrollX, scrollY, zoom } = api.getAppState();
    return [
      (event.clientX - offsetLeft) / zoom.value - scrollX,
      (event.clientY - offsetTop) / zoom.value - scrollY,
    ];
  };

  const erase = () => {
    if (!erasing) {
      return;
    }
    cancelAnimationFrame(erasing.frame);
    erasing.frame = 0;
    const { track, size, state, before, added } = erasing;
    const radius = size / 2 / api.getAppState().zoom.value;
    const original = api.getSceneElementsIncludingDeleted();
    let elements: readonly ExcalidrawElement[] = original;
    for (let i = 0; i < Math.max(1, track.length - 1); i++) {
      elements =
        eraseAlong(
          elements,
          track[i],
          track[i + 1] ?? track[i],
          radius,
          state,
          (id) => added.add(id),
        ) ?? elements;
    }
    erasing.track = track.slice(-1);
    if (elements === original) {
      return;
    }
    const kept = new Set(elements);
    for (const element of original) {
      if (
        !kept.has(element) &&
        !added.has(element.id) &&
        !before.has(element.id)
      ) {
        before.set(element.id, element);
      }
    }
    api.updateScene({
      elements,
      captureUpdate: CaptureUpdateAction.EVENTUALLY,
    });
  };

  const end = () => {
    if (!erasing) {
      return;
    }
    cancelAnimationFrame(erasing.frame);
    const { before, added } = erasing;
    erasing = null;
    ring.hide();
    if (before.size) {
      // one step to undo: the editor records only what is new to it by then
      api.updateScene({
        elements: api
          .getSceneElementsIncludingDeleted()
          .map((element) =>
            before.has(element.id) || added.has(element.id)
              ? newElementWith(element, {}, true)
              : element,
          ),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    }
  };

  /** It was the first of two fingers: nothing was meant to be erased. */
  const giveBack = () => {
    const { down, before, added, frame } = erasing!;
    cancelAnimationFrame(frame);
    erasing = null;
    ring.hide();
    if (before.size) {
      api.updateScene({
        elements: api.getSceneElementsIncludingDeleted().map((element) => {
          const old = before.get(element.id);
          if (old) {
            const { version, versionNonce, updated, index, ...props } = old;
            return newElementWith(element, props as Partial<typeof element>);
          }
          return added.has(element.id)
            ? newElementWith(element, { isDeleted: true })
            : element;
        }),
        captureUpdate: CaptureUpdateAction.EVENTUALLY,
      });
    }
    const again = new PointerEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: down.pointerId,
      pointerType: down.pointerType,
      isPrimary: down.isPrimary,
      clientX: down.clientX,
      clientY: down.clientY,
      button: down.button,
      buttons: down.buttons,
      pressure: down.pressure,
    });
    returned.add(again);
    down.target?.dispatchEvent(again);
  };

  const onDown = (event: PointerEvent) => {
    if (returned.has(event)) {
      return;
    }
    if (erasing) {
      if (
        event.pointerType === "touch" &&
        erasing.down.pointerType === "touch"
      ) {
        giveBack();
      } else if (event.pointerType === "touch") {
        // the hand that holds the pen
        event.stopPropagation();
      }
      return;
    }
    const state = api.getAppState();
    const eraser = getState();
    if (
      // the editor's own does the rest
      (eraser.kind === "whole" && !eraser.highlighterOnly) ||
      holdingSpace ||
      state.viewModeEnabled ||
      state.editingTextElement ||
      !(event.target instanceof HTMLCanvasElement) ||
      !event.target.classList.contains("interactive") ||
      !(
        isErasingPress(event) ||
        (state.activeTool.type === "eraser" && event.button === 0)
      ) ||
      // with a pen around, a finger moves the canvas
      (event.pointerType === "touch" && state.penMode)
    ) {
      return;
    }
    event.stopPropagation();
    erasing = {
      down: event,
      size: eraser.kind === "whole" ? WHOLE_SIZE : ERASER_SIZES[eraser.size],
      state: eraser,
      track: [toScene(event)],
      frame: 0,
      before: new Map(),
      added: new Set(),
    };
    ring.show(event, erasing.size);
    // a finger may be the first of two
    if (event.pointerType !== "touch") {
      erase();
    }
  };

  const onMove = (event: PointerEvent) => {
    if (event.pointerId !== erasing?.down.pointerId) {
      return;
    }
    event.stopPropagation();
    erasing.track.push(toScene(event));
    ring.show(event, erasing.size);
    erasing.frame ||= requestAnimationFrame(erase);
  };

  const onUp = (event: PointerEvent) => {
    if (event.pointerId !== erasing?.down.pointerId) {
      return;
    }
    event.stopPropagation();
    if (event.type === "pointerup") {
      erasing.track.push(toScene(event));
      erase();
    }
    end();
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === " ") {
      holdingSpace = event.type === "keydown";
    }
  };
  const onBlur = () => {
    holdingSpace = false;
    end();
  };

  const pointers = [
    ["pointerdown", onDown],
    ["pointermove", onMove],
    ["pointerup", onUp],
    ["pointercancel", onUp],
  ] as const;
  for (const [type, listener] of pointers) {
    window.addEventListener(type, listener, true);
  }
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", onKey, true);
  window.addEventListener("blur", onBlur);
  return () => {
    end();
    for (const [type, listener] of pointers) {
      window.removeEventListener(type, listener, true);
    }
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("keyup", onKey, true);
    window.removeEventListener("blur", onBlur);
  };
};
