/**
 * The editor's long press opens its menu only with its selection tool. With a
 * pen around fingers don't draw, so one that rests opens it with any tool.
 */
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

/** as long as the editor's own, in ms */
const REST = 500;
/** a finger is never quite still, in screen pixels */
const STILL = 6;
/** with these the editor's own does it */
const EDITORS = ["selection", "lasso", "text", "image"];

export const openMenuWithRestingFinger = (api: ExcalidrawImperativeAPI) => {
  const down = new Set<number>();
  let rest: { id: number; x: number; y: number; timer: number } | null = null;

  const drop = () => {
    if (rest) {
      window.clearTimeout(rest.timer);
      rest = null;
    }
  };
  const onDown = (event: PointerEvent) => {
    drop();
    if (event.pointerType !== "touch") {
      return;
    }
    down.add(event.pointerId);
    const { target, pointerId: id, clientX: x, clientY: y } = event;
    const { activeTool, penMode, viewModeEnabled, contextMenu } =
      api.getAppState();
    if (
      down.size > 1 ||
      !penMode ||
      viewModeEnabled ||
      // this touch closes it
      contextMenu ||
      EDITORS.includes(activeTool.type) ||
      !(target instanceof HTMLCanvasElement) ||
      !target.classList.contains("interactive")
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      rest = null;
      target.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
        }),
      );
    }, REST);
    rest = { id, x, y, timer };
  };
  const onMove = (event: PointerEvent) => {
    if (
      rest?.id === event.pointerId &&
      Math.hypot(event.clientX - rest.x, event.clientY - rest.y) > STILL
    ) {
      drop();
    }
  };
  const onUp = (event: PointerEvent) => {
    down.delete(event.pointerId);
    if (rest?.id === event.pointerId) {
      drop();
    }
  };

  const listeners = [
    ["pointerdown", onDown],
    ["pointermove", onMove],
    ["pointerup", onUp],
    ["pointercancel", onUp],
  ] as const;
  for (const [type, listener] of listeners) {
    window.addEventListener(type, listener, true);
  }
  return () => {
    drop();
    for (const [type, listener] of listeners) {
      window.removeEventListener(type, listener, true);
    }
  };
};
