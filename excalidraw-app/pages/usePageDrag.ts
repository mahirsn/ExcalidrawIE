/**
 * Moving a page in the panel: held down, it comes along with the finger, and
 * goes to where it is let go. The list scrolls when it is held at its edge.
 */
import { useEffect, useRef, useState } from "react";

import type { RefObject } from "react";

/** in ms: a touch that moves before scrolls the list */
const HOLD = 350;
/** in screen pixels */
const STILL = 8;
const EDGE = 56;
const SCROLL = 9;

export type PageDrag = {
  /** which of those in the list */
  from: number;
  to: number;
  /** where the finger is, from the corner of the list's content */
  x: number;
  y: number;
};

export const usePageDrag = (
  list: RefObject<HTMLElement | null>,
  {
    count,
    columns,
    row,
    onDrop,
  }: {
    count: number;
    columns: number;
    row: number;
    onDrop: (from: number, to: number) => void;
  },
) => {
  const [drag, setDrag] = useState<PageDrag | null>(null);
  const latest = useRef({ count, columns, row, onDrop });
  latest.current = { count, columns, row, onDrop };
  const stopRef = useRef<(() => void) | null>(null);
  useEffect(() => () => stopRef.current?.(), []);

  const start = (event: React.PointerEvent, from: number) => {
    const element = list.current;
    if (event.button !== 0 || !element || stopRef.current) {
      return;
    }
    const { pointerId } = event;
    let [x, y] = [event.clientX, event.clientY];
    const [downX, downY] = [x, y];
    let held: PageDrag | null = null;
    let frame = 0;

    const follow = () => {
      const { count, columns, row } = latest.current;
      const box = element.getBoundingClientRect();
      const inX = x - box.left;
      const inY = y - box.top + element.scrollTop;
      const column = Math.min(
        columns - 1,
        Math.max(0, Math.floor((inX / box.width) * columns)),
      );
      const line = Math.max(0, Math.floor(inY / row));
      held = {
        from,
        to: Math.min(count - 1, line * columns + column),
        x: inX,
        y: inY,
      };
      setDrag(held);
    };
    const scroll = () => {
      const { top, bottom } = element.getBoundingClientRect();
      const by = y < top + EDGE ? -SCROLL : y > bottom - EDGE ? SCROLL : 0;
      if (by) {
        element.scrollTop += by;
        follow();
      }
      frame = requestAnimationFrame(scroll);
    };
    const timer = window.setTimeout(() => {
      navigator.vibrate?.(10);
      follow();
      frame = requestAnimationFrame(scroll);
    }, HOLD);

    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) {
        return;
      }
      [x, y] = [event.clientX, event.clientY];
      if (held) {
        follow();
      } else if (Math.hypot(x - downX, y - downY) > STILL) {
        stop();
      }
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) {
        return;
      }
      const end = event.type === "pointerup" ? held : null;
      const wasHeld = !!held;
      stop();
      if (wasHeld) {
        // lifting the finger is no tap on the page
        const swallow = (event: Event) => {
          event.stopPropagation();
          event.preventDefault();
        };
        window.addEventListener("click", swallow, true);
        window.setTimeout(
          () => window.removeEventListener("click", swallow, true),
          50,
        );
      }
      if (end && end.to !== end.from) {
        latest.current.onDrop(end.from, end.to);
      }
    };
    // the browser would take the touch to scroll, or for its menu
    const keep = (event: Event) => {
      if (held) {
        event.preventDefault();
      }
    };
    const stop = () => {
      stopRef.current = null;
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      setDrag(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("touchmove", keep);
      window.removeEventListener("contextmenu", keep, true);
    };
    stopRef.current = stop;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("touchmove", keep, { passive: false });
    window.addEventListener("contextmenu", keep, true);
  };

  return { drag, start };
};
