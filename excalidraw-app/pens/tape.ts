/**
 * Tape over what is to be learnt: a tap lifts it, another puts it back. It is
 * a stroke of its own pen, so it is moved, erased and shared like others;
 * lifting it isn't a change to undo.
 */
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import { useEffect } from "react";

import type {
  ExcalidrawElement,
  ExcalidrawFreeDrawElement,
} from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { isErasingPress } from "../penButton";
import { inkWidth } from "../shapes/ink";

/** how much of lifted tape is still seen, in percent */
const LIFTED = 15;
/** a tap is as short, and moves as little */
const TAP_MS = 300;
const TAP_PX = 8;

/** with these a tap does nothing else that matters */
const TAPPING_TOOLS = ["hand", "selection", "lasso", "custom"];

export const isTape = (
  element: ExcalidrawElement,
): element is ExcalidrawFreeDrawElement =>
  element.type === "freedraw" && element.customData?.mmsPen === "tape";

const isLifted = (tape: ExcalidrawElement) => !!tape.customData?.mmsLifted;

/** Lifted, it remembers how opaque it was. */
export const setLifted = (tape: ExcalidrawFreeDrawElement, lifted: boolean) => {
  if (isLifted(tape) === lifted) {
    return tape;
  }
  const { mmsOpacity, ...customData } = tape.customData ?? {};
  return newElementWith(tape, {
    opacity: lifted
      ? Math.min(LIFTED, tape.opacity)
      : typeof mmsOpacity === "number"
      ? Math.max(0, Math.min(100, mmsOpacity))
      : 100,
    customData: {
      ...customData,
      mmsLifted: lifted,
      ...(lifted && { mmsOpacity: tape.opacity }),
    },
  });
};

/** Whether a spot is on the tape, however it was moved or turned. */
export const isOnTape = (
  tape: Pick<
    ExcalidrawFreeDrawElement,
    "x" | "y" | "width" | "height" | "angle" | "points"
  >,
  [px, py]: readonly [number, number],
  reach: number,
) => {
  const xs = tape.points.map((point) => point[0]);
  const ys = tape.points.map((point) => point[1]);
  const cx = tape.x + Math.min(...xs) + tape.width / 2;
  const cy = tape.y + Math.min(...ys) + tape.height / 2;
  const [cos, sin] = [Math.cos(-tape.angle), Math.sin(-tape.angle)];
  const x = cx + (px - cx) * cos - (py - cy) * sin - tape.x;
  const y = cy + (px - cx) * sin + (py - cy) * cos - tape.y;
  return tape.points.some(([ax, ay], i) => {
    const [bx, by] = tape.points[i + 1] ?? [ax, ay];
    const length = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = length
      ? Math.max(
          0,
          Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length),
        )
      : 0;
    return Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) <= reach;
  });
};

const updateTapes = (
  api: ExcalidrawImperativeAPI,
  change: (tape: ExcalidrawFreeDrawElement) => ExcalidrawElement,
) =>
  api.updateScene({
    elements: api
      .getSceneElementsIncludingDeleted()
      .map((element) =>
        !element.isDeleted && isTape(element) ? change(element) : element,
      ),
    captureUpdate: CaptureUpdateAction.NEVER,
  });

/** Lifts every tape, or puts all back when none is left to lift. */
export const toggleAllTapes = (api: ExcalidrawImperativeAPI) => {
  const lift = api
    .getSceneElements()
    .some((element) => isTape(element) && !isLifted(element));
  updateTapes(api, (tape) => setLifted(tape, lift));
};

/** Tells of short taps on the canvas that do nothing else. */
export const watchTaps = (
  api: ExcalidrawImperativeAPI,
  onTap: (x: number, y: number) => void,
) => {
  let down: PointerEvent | null = null;
  let fingers = 0;

  const onDown = (event: PointerEvent) => {
    fingers++;
    const { activeTool, penMode, viewModeEnabled } = api.getAppState();
    const canTap =
      viewModeEnabled ||
      TAPPING_TOOLS.includes(activeTool.type) ||
      // the pen writes, and the finger is free
      (penMode && event.pointerType === "touch");
    down =
      fingers === 1 &&
      canTap &&
      event.button === 0 &&
      !isErasingPress(event) &&
      event.target instanceof HTMLCanvasElement &&
      event.target.classList.contains("interactive")
        ? event
        : null;
  };

  const onUp = (event: PointerEvent) => {
    fingers = Math.max(0, fingers - 1);
    const from = down;
    down = null;
    if (
      !from ||
      event.type !== "pointerup" ||
      event.pointerId !== from.pointerId ||
      event.timeStamp - from.timeStamp > TAP_MS ||
      Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) >
        TAP_PX
    ) {
      return;
    }
    const { offsetLeft, offsetTop, scrollX, scrollY, zoom } = api.getAppState();
    onTap(
      (event.clientX - offsetLeft) / zoom.value - scrollX,
      (event.clientY - offsetTop) / zoom.value - scrollY,
    );
  };

  window.addEventListener("pointerdown", onDown, true);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("pointercancel", onUp, true);
  return () => {
    window.removeEventListener("pointerdown", onDown, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointercancel", onUp, true);
  };
};

export const useTapeTaps = (api: ExcalidrawImperativeAPI) =>
  useEffect(
    () =>
      watchTaps(api, (x, y) => {
        const tape = api
          .getSceneElements()
          .findLast(
            (element) =>
              isTape(element) &&
              isOnTape(element, [x, y], inkWidth(element) / 2),
          );
        if (tape) {
          updateTapes(api, (other) =>
            other.id === tape.id ? setLifted(other, !isLifted(other)) : other,
          );
        }
      }),
    [api],
  );
