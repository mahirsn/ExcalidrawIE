/**
 * Who hears of fingers and pens before the pages, the pens and the editor.
 * Listeners on the window are called in the order they were added, and these
 * are added when the app is loaded. An event that is stopped here is one
 * nobody else hears of.
 */
export type FirstPointer = {
  onDown(event: PointerEvent): void;
  onMove(event: PointerEvent): void;
  onUp(event: PointerEvent): void;
  /** touches and long presses, as the browser tells them besides */
  onOther(event: Event): void;
};

let first: FirstPointer | null = null;

/** Returns what ends it. */
export const hearPointersFirst = (listener: FirstPointer) => {
  first = listener;
  return () => {
    if (first === listener) {
      first = null;
    }
  };
};

/** Nobody else hears of it. */
export const keepEvent = (event: Event) => {
  event.preventDefault();
  event.stopImmediatePropagation();
};

const listeners = [
  ["pointerdown", (event: Event) => first?.onDown(event as PointerEvent)],
  ["pointermove", (event: Event) => first?.onMove(event as PointerEvent)],
  ["pointerup", (event: Event) => first?.onUp(event as PointerEvent)],
  ["pointercancel", (event: Event) => first?.onUp(event as PointerEvent)],
  ["touchstart", (event: Event) => first?.onOther(event)],
  ["touchmove", (event: Event) => first?.onOther(event)],
  ["contextmenu", (event: Event) => first?.onOther(event)],
] as const;

for (const [type, listener] of listeners) {
  window.addEventListener(type, listener, { capture: true, passive: false });
}
