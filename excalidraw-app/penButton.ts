import { POINTER_BUTTON } from "@excalidraw/common";
import { useEffect } from "react";

declare global {
  interface Window {
    /** set by the Android app (mobile/, MainActivity) */
    mmsnotesPen?: { isErasing(): boolean };
  }
}

// `buttons` bits: barrel button, second barrel button, eraser tip
const PEN_BUTTONS = 2 | 4 | 32;

/** The pen touches with its button held, or with its eraser tip. */
export const isErasingPress = (event: PointerEvent) =>
  event.pointerType === "pen" &&
  (event.button === POINTER_BUTTON.ERASER ||
    !!(event.buttons & PEN_BUTTONS) ||
    !!window.mmsnotesPen?.isErasing());

/** Long presses report their context menu this long after the pen lands. */
const CONTEXT_MENU_MS = 1000;

/**
 * Touching the canvas with the pen's side button held erases until the pen
 * is lifted. The editor already does this for a pen's eraser tip, so the
 * press is handed to it as one.
 */
export const usePenButtonEraser = () => {
  useEffect(() => {
    let erasedAt = -Infinity;

    const onPointerDown = (event: PointerEvent) => {
      if (
        !(event.target instanceof HTMLCanvasElement) ||
        !isErasingPress(event)
      ) {
        return;
      }
      erasedAt = event.timeStamp;
      Object.defineProperty(event, "button", { value: POINTER_BUTTON.ERASER });
    };

    // browsers treat the side button as a right click
    const onContextMenu = (event: MouseEvent) => {
      if (event.timeStamp - erasedAt < CONTEXT_MENU_MS) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("contextmenu", onContextMenu, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("contextmenu", onContextMenu, true);
    };
  }, []);
};
