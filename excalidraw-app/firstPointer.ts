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

/** the last to come is asked first */
let all: readonly FirstPointer[] = [];

/** Returns what ends it. */
export const hearPointersFirst = (listener: FirstPointer) => {
  all = [listener, ...all];
  return () => {
    all = all.filter((other) => other !== listener);
  };
};

/** Until one keeps the event for itself. */
const tell = (event: Event, how: (listener: FirstPointer) => void) => {
  for (const listener of all) {
    how(listener);
    if (event.cancelBubble) {
      return;
    }
  }
};

/** Nobody else hears of it. */
export const keepEvent = (event: Event) => {
  event.preventDefault();
  event.stopImmediatePropagation();
};

const listeners: [
  type: string,
  how: (listener: FirstPointer, event: any) => void,
][] = [
  ["pointerdown", (listener, event) => listener.onDown(event)],
  ["pointermove", (listener, event) => listener.onMove(event)],
  ["pointerup", (listener, event) => listener.onUp(event)],
  ["pointercancel", (listener, event) => listener.onUp(event)],
  ["touchstart", (listener, event) => listener.onOther(event)],
  ["touchmove", (listener, event) => listener.onOther(event)],
  ["contextmenu", (listener, event) => listener.onOther(event)],
];

for (const [type, how] of listeners) {
  window.addEventListener(
    type,
    (event) => tell(event, (listener) => how(listener, event)),
    { capture: true, passive: false },
  );
}
