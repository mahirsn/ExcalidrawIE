/**
 * A pad to write on in large, for small writing on the paper. What the pen
 * does on it is told to the editor again, made small, where the box on the
 * paper is: so the strokes are the editor's own, with every kind of pen, the
 * eraser and undo.
 */
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { hearPointersFirst, keepEvent } from "../firstPointer";
import { layoutPages } from "../pages/layout";
import { LINE_GAP } from "../pages/state";

import {
  back,
  forward,
  FULL,
  keepOnPages,
  nextLine,
  pageOf,
  pushInto,
} from "./focus";

import type { PageSettings } from "../pages/state";
import type { Box, Line } from "./focus";

/** the pad is this many times as large as the box on the screen */
const LARGER = 3;
/** a full pad goes on when the pen has rested for this long, in ms */
const REST = 700;
/** the editor paints a moment after it changed, in ms */
const PAINTING = 400;
/** room around the box, in screen pixels */
const ROOM = { top: 90, side: 16, bottom: 24 };

export type Pad = {
  forward(): void;
  back(): void;
  nextLine(): void;
  /** by so much, in screen pixels */
  drag(x: number, y: number): void;
  close(): void;
};

export const openPad = (
  api: ExcalidrawImperativeAPI,
  container: HTMLElement,
  canvas: HTMLCanvasElement,
  frame: HTMLElement,
  getPages: () => PageSettings,
): Pad => {
  const paper = canvas.getContext("2d")!;
  const size = () => {
    const zoom = api.getAppState().zoom.value;
    return {
      width: canvas.clientWidth / LARGER / zoom,
      height: canvas.clientHeight / LARGER / zoom,
    };
  };
  let spot = { x: 0, y: 0 };
  /** where lines begin when there is no page */
  let margin = 0;
  const box = (): Box => ({ ...spot, ...size() });

  const pages = () => {
    const settings = getPages();
    return settings.enabled
      ? layoutPages(api.getSceneElements(), settings.origin).pages
      : [];
  };
  const line = (): Line => {
    const { width, height } = box();
    const page = pageOf(box(), pages());
    if (page) {
      const side = page.width * 0.06;
      return {
        left: page.x + side,
        right: page.x + page.width - side / 2,
        gap: LINE_GAP * Math.max(1, Math.round((height * 0.6) / LINE_GAP)),
      };
    }
    const { width: seen, zoom } = api.getAppState();
    return {
      left: margin,
      right: margin + (seen - 2 * ROOM.side) / zoom.value - width / 4,
      gap: height * 0.7,
    };
  };

  // ---- what it shows ----

  let request = 0;
  let until = 0;
  const paint = () => {
    const ratio = window.devicePixelRatio || 1;
    const [width, height] = [canvas.clientWidth, canvas.clientHeight];
    if (
      canvas.width !== Math.round(width * ratio) ||
      canvas.height !== Math.round(height * ratio)
    ) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const { scrollX, scrollY, zoom, offsetLeft, offsetTop } = api.getAppState();
    const [left, top] = [
      (spot.x + scrollX) * zoom.value,
      (spot.y + scrollY) * zoom.value,
    ];
    frame.style.transform = `translate(${left}px, ${top}px)`;
    frame.style.width = `${width / LARGER}px`;
    frame.style.height = `${height / LARGER}px`;

    paper.setTransform(1, 0, 0, 1, 0, 0);
    paper.clearRect(0, 0, canvas.width, canvas.height);
    paper.scale(ratio * LARGER, ratio * LARGER);
    paper.translate(-left - offsetLeft, -top - offsetTop);
    paper.imageSmoothingQuality = "high";
    // all that is painted there: a PDF, and on it the drawing and the stroke
    // at hand
    for (const picture of [
      ".mms-pages canvas",
      "canvas.excalidraw__canvas:not(.interactive)",
    ].flatMap((selector) => [
      ...container.querySelectorAll<HTMLCanvasElement>(selector),
    ])) {
      const at = picture.getBoundingClientRect();
      if (
        picture.width &&
        picture.height &&
        at.right > left + offsetLeft &&
        at.bottom > top + offsetTop &&
        at.left < left + offsetLeft + width / LARGER &&
        at.top < top + offsetTop + height / LARGER
      ) {
        paper.drawImage(picture, at.left, at.top, at.width, at.height);
      }
    }
    // writing here, it goes on by itself
    paper.setTransform(ratio, 0, 0, ratio, 0, 0);
    paper.fillStyle = "rgba(105, 101, 219, 0.1)";
    paper.fillRect(width * FULL, 0, width * (1 - FULL), height);
  };
  const follow = (now: number) => {
    paint();
    request = now < until ? requestAnimationFrame(follow) : 0;
  };
  const show = () => {
    until = performance.now() + PAINTING;
    request ||= requestAnimationFrame(follow);
  };

  /** Not under the bars, and not under the pad. */
  const bringIntoView = () => {
    const { scrollX, scrollY, zoom, width, offsetTop } = api.getAppState();
    const { x, y, width: w, height: h } = box();
    const [left, top] = [
      (x + scrollX) * zoom.value,
      (y + scrollY) * zoom.value,
    ];
    const bottom =
      canvas.parentElement!.getBoundingClientRect().top - offsetTop;
    const dx = pushInto(
      left,
      left + w * zoom.value,
      ROOM.side,
      width - ROOM.side,
    );
    const dy = pushInto(
      top,
      top + h * zoom.value,
      ROOM.top,
      bottom - ROOM.bottom,
    );
    if (dx || dy) {
      api.updateScene({
        appState: {
          scrollX: scrollX + dx / zoom.value,
          scrollY: scrollY + dy / zoom.value,
        },
      });
    }
  };
  const go = (to: { x: number; y: number }) => {
    window.clearTimeout(resting);
    spot = { x: to.x, y: to.y };
    bringIntoView();
    show();
  };

  const step = (way: (box: Box, line: Line) => Box) => {
    const [from, on] = [box(), line()];
    go(keepOnPages(from, way(from, on), pages(), on.gap));
  };

  // ---- writing on it ----

  let held: { pointer: number; rect: DOMRect; full: boolean } | null = null;
  let resting = 0;

  const tell = (event: PointerEvent, rect: DOMRect) => {
    const target = container.querySelector("canvas.interactive");
    const { scrollX, scrollY, zoom, offsetLeft, offsetTop } = api.getAppState();
    const small = (event: PointerEvent): PointerEventInit => ({
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: event.pointerId,
      // a finger moves the paper, but here it writes
      pointerType: event.pointerType === "touch" ? "mouse" : event.pointerType,
      isPrimary: event.isPrimary,
      button: event.button,
      buttons: event.buttons,
      pressure: event.pointerType === "touch" ? 0.5 : event.pressure,
      tiltX: event.tiltX,
      tiltY: event.tiltY,
      clientX:
        (event.clientX - rect.left) / LARGER +
        (spot.x + scrollX) * zoom.value +
        offsetLeft,
      clientY:
        (event.clientY - rect.top) / LARGER +
        (spot.y + scrollY) * zoom.value +
        offsetTop,
    });
    target?.dispatchEvent(
      new PointerEvent(event.type, {
        ...small(event),
        coalescedEvents: (event.getCoalescedEvents?.() ?? []).map(
          (place) => new PointerEvent("pointermove", small(place)),
        ),
      }),
    );
  };

  const unhear = hearPointersFirst({
    onDown: (event) => {
      if (!event.isTrusted || (event.target !== canvas && !held)) {
        return;
      }
      keepEvent(event);
      // the hand that holds the pen lies on it too
      const isHand = event.pointerType === "touch" && api.getAppState().penMode;
      if (held || isHand) {
        return;
      }
      window.clearTimeout(resting);
      held = {
        pointer: event.pointerId,
        rect: canvas.getBoundingClientRect(),
        full: false,
      };
      tell(event, held.rect);
      show();
    },
    onMove: (event) => {
      if (event.isTrusted && held?.pointer === event.pointerId) {
        keepEvent(event);
        const { rect } = held;
        held.full ||= event.clientX > rect.left + rect.width * FULL;
        tell(event, rect);
        show();
      }
    },
    onUp: (event) => {
      if (event.isTrusted && held?.pointer === event.pointerId) {
        keepEvent(event);
        const { rect, full } = held;
        held = null;
        tell(event, rect);
        show();
        if (full && api.getAppState().activeTool.type === "freedraw") {
          resting = window.setTimeout(() => step(forward), REST);
        }
      }
    },
    onOther: (event) => {
      if (held || event.target === canvas) {
        keepEvent(event);
      }
    },
  });

  const unwatch = api.onChange(show);
  const resized = new ResizeObserver(() => {
    bringIntoView();
    show();
  });
  resized.observe(canvas);

  // it begins at the top of what is in view, where a line begins
  const { scrollX, scrollY, zoom } = api.getAppState();
  margin = -scrollX + (ROOM.side * 4) / zoom.value;
  spot = { x: margin, y: -scrollY + (ROOM.top + 40) / zoom.value };
  const onPage = pages().find(({ y, height }) => y + height > spot.y);
  if (onPage) {
    spot = { x: onPage.x, y: Math.max(spot.y, onPage.y) };
    spot.x = line().left;
  }
  go(spot);

  return {
    forward: () => step(forward),
    back: () => step(back),
    nextLine: () => step(nextLine),
    drag: (x, y) => {
      const { zoom } = api.getAppState();
      spot = { x: spot.x + x / zoom.value, y: spot.y + y / zoom.value };
      if (!pages().length) {
        margin = Math.min(margin, spot.x);
      }
      show();
    },
    close: () => {
      window.clearTimeout(resting);
      cancelAnimationFrame(request);
      unhear();
      unwatch();
      resized.disconnect();
    },
  };
};
