/**
 * Fingers and pens on the pages. Nothing is drawn beside the paper, and a
 * stroke stays on the page it began on. Two fingers, or one where a finger
 * doesn't draw, move the pages exactly as far as they go, and the pages glide
 * on when let go. The editor doesn't hear of what is handled here.
 */
import { flushSync } from "react-dom";

import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

import { glideAt, glideOf } from "./glide";

import type { Page, Rect } from "./layout";

export type PageLimits = {
  pages: readonly Page[];
  bounds: Rect;
  offsets: { top: number; right: number; bottom: number; left: number };
  /**
   * How much further a page that is wider than the screen can be moved, so
   * that its edges come out from below what lies at the sides.
   */
  sides: { left: number; right: number };
  minZoom: number;
  /** neither zooming nor scrolling with one finger, so that nothing slips */
  locked: boolean;
  /**
   * Told how far the last page is pulled up beyond its end, in screen pixels,
   * and at last whether it was let go.
   */
  onPull: (pixels: number, done: boolean) => void;
  /**
   * Told how far the page is drawn sideways beyond its edge, and at last
   * whether it was let go, and how fast, in screen pixels per ms.
   */
  onTurn: ((pixels: number, done: boolean, speed: number) => void) | null;
};

type View = { scrollX: number; scrollY: number; zoom: number };
type Spot = { x: number; y: number };

const MAX_ZOOM = 30;
/** a finger that moved less may still be a tap, in screen pixels */
const TAP = 6;
/** fingers whose distance changed less only scroll */
const PINCH = 0.08;
/** pages let go slower than this, in screen pixels per ms, just stay */
const SLOWEST = 0.15;

const NOT_DRAWING = [
  "selection",
  "lasso",
  "hand",
  "eraser",
  "laser",
  "custom",
] as const;
/** with a pen around, a finger still works with these */
const FINGER_TOOLS = ["selection", "lasso", "text", "image"] as const;

const isOneOf = (tool: string, tools: readonly string[]) =>
  tools.includes(tool);

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

/** The nearest view that shows only pages; what is smaller goes in the middle. */
export const limitView = (
  view: View,
  { bounds, offsets, sides, minZoom }: PageLimits,
  { width, height }: { width: number; height: number },
): View => {
  const zoom = clamp(view.zoom, minZoom, MAX_ZOOM);
  // by and by, as it grows beyond the screen: nothing jumps
  const beyond = Math.max(
    0,
    bounds.width * zoom - (width - offsets.left - offsets.right),
  );
  const axis = (
    scroll: number,
    start: number,
    size: number,
    visible: number,
    before: number,
    after: number,
  ) => {
    const max = before / zoom - start;
    const min = (visible - after) / zoom - start - size;
    return min > max ? (min + max) / 2 : clamp(scroll, min, max);
  };
  return {
    zoom,
    scrollX: axis(
      view.scrollX,
      bounds.x,
      bounds.width,
      width,
      offsets.left + Math.min(beyond, sides.left),
      offsets.right + Math.min(beyond, sides.right),
    ),
    scrollY: axis(
      view.scrollY,
      bounds.y,
      bounds.height,
      height,
      offsets.top,
      offsets.bottom,
    ),
  };
};

export const viewOf = ({ scrollX, scrollY, zoom }: AppState): View => ({
  scrollX,
  scrollY,
  zoom: zoom.value,
});

export const handlePagePointers = (
  api: ExcalidrawImperativeAPI,
  getLimits: () => PageLimits,
) => {
  const isCanvas = (target: EventTarget | null) =>
    target instanceof HTMLCanvasElement &&
    target.classList.contains("interactive");

  const toScene = (event: PointerEvent): Spot => {
    const { offsetLeft, offsetTop, scrollX, scrollY, zoom } = api.getAppState();
    return {
      x: (event.clientX - offsetLeft) / zoom.value - scrollX,
      y: (event.clientY - offsetTop) / zoom.value - scrollY,
    };
  };

  // ---- moving the pages ----

  const fingers = new Map<number, Spot>();
  /** fingers the editor wasn't told of */
  const hidden = new Set<number>();
  /** the pages follow the fingers, until all are lifted */
  let moving: {
    view: View;
    center: Spot;
    spread: number;
    pinching: boolean;
    zoomed: boolean;
    /** how far they went, and where they were lately: the speed */
    way: Spot;
    trail: (Spot & { at: number })[];
    /** how far the end is pulled up, in screen pixels */
    pull: number;
    /** and how far the page is drawn sideways */
    turn: number;
  } | null = null;
  /** where a single finger landed that may move the pages */
  let landed: Spot | null = null;
  let penDown = false;
  /** when the fingers moved, if the pages haven't followed them yet */
  let movedAt = 0;
  let following = 0;
  let glide = 0;

  const show = (view: View, pinching: boolean) =>
    // at once, so that the drawing and the paper move in the same frame
    flushSync(() =>
      api.updateScene({
        appState: {
          scrollX: view.scrollX,
          scrollY: view.scrollY,
          zoom: { value: view.zoom } as AppState["zoom"],
          shouldCacheIgnoreZoom: pinching,
        },
      }),
    );

  const stopGliding = () => {
    cancelAnimationFrame(glide);
    glide = 0;
  };

  const measure = () => {
    const spots = [...fingers.values()].slice(0, 2);
    const [a, b = a] = spots;
    return {
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      spread: Math.hypot(a.x - b.x, a.y - b.y),
    };
  };

  const startMoving = () => {
    landed = null;
    moving = {
      view: viewOf(api.getAppState()),
      ...measure(),
      pinching: false,
      zoomed: false,
      way: { x: 0, y: 0 },
      trail: [],
      pull: 0,
      turn: 0,
    };
  };

  /** A finger more or less: go on from here without a jump. */
  const regrip = () => {
    if (moving && fingers.size) {
      moving = { ...moving, ...measure(), pinching: false };
    }
  };

  const follow = (at: number) => {
    if (!moving) {
      return;
    }
    const { center, spread } = measure();
    const state = api.getAppState();
    const { view } = moving;
    let { zoom } = view;
    if (moving.spread && spread && !getLimits().locked) {
      const ratio = spread / moving.spread;
      if (moving.pinching) {
        zoom = clamp(zoom * ratio, getLimits().minZoom, MAX_ZOOM);
        moving.spread = spread;
      } else if (Math.abs(ratio - 1) > PINCH) {
        moving.pinching = moving.zoomed = true;
        if (moving.pull) {
          moving.pull = 0;
          getLimits().onPull(0, true);
        }
        if (moving.turn) {
          moving.turn = 0;
          getLimits().onTurn?.(0, true, 0);
        }
        moving.spread = spread;
      }
    }
    // what was between the fingers stays there
    const [fromX, fromY] = [
      moving.center.x - state.offsetLeft,
      moving.center.y - state.offsetTop,
    ];
    const [toX, toY] = [
      center.x - state.offsetLeft,
      center.y - state.offsetTop,
    ];
    const limits = getLimits();
    const wanted = view.scrollY + toY / zoom - fromY / view.zoom;
    const wantedX = view.scrollX + toX / zoom - fromX / view.zoom;
    moving.view = limitView(
      {
        zoom,
        scrollX: wantedX,
        scrollY: wanted,
      },
      limits,
      state,
    );
    if (limits.onTurn && !moving.zoomed) {
      moving.turn += (wantedX - moving.view.scrollX) * zoom;
      limits.onTurn(moving.turn, false, 0);
    }
    if (!moving.zoomed) {
      const before = moving.pull;
      const back = (wanted - view.scrollY) * zoom;
      if (before && back > 0) {
        // on the way back the page waits until the pull is used up
        moving.pull = Math.max(0, before - back);
        moving.view.scrollY = view.scrollY + Math.max(0, back - before) / zoom;
      } else {
        moving.pull = before + Math.max(0, moving.view.scrollY - wanted) * zoom;
      }
      if (moving.pull !== before) {
        limits.onPull(moving.pull, false);
      }
    }
    moving.way = {
      x: moving.way.x + toX - fromX,
      y: moving.way.y + toY - fromY,
    };
    moving.center = center;
    moving.trail = [
      ...moving.trail.filter((spot) => at - spot.at < 100),
      { at, ...moving.way },
    ];
    show(moving.view, moving.zoomed);
  };

  /**
   * Each finger tells of itself, and half of them moved looks like a pinch:
   * the pages follow once a frame, when all have.
   */
  const followSoon = (at: number) => {
    movedAt = at;
    following ||= requestAnimationFrame(followNow);
  };
  const followNow = () => {
    cancelAnimationFrame(following);
    following = 0;
    if (movedAt) {
      const at = movedAt;
      movedAt = 0;
      follow(at);
    }
  };

  const letGo = (at: number, cancelled: boolean) => {
    if (!moving) {
      return;
    }
    const { trail, zoomed, pull, turn } = moving;
    let { view } = moving;
    moving = null;
    const { onTurn } = getLimits();
    if (onTurn && !zoomed) {
      const [from, to] = [trail[0], trail[trail.length - 1]];
      const time = from ? to.at - from.at : 0;
      const speed = time > 10 && at - to.at < 60 ? (to.x - from.x) / time : 0;
      onTurn(cancelled ? 0 : turn, true, cancelled ? 0 : speed);
      if (Math.abs(turn) > TAP) {
        return;
      }
    }
    if (pull) {
      getLimits().onPull(cancelled ? 0 : pull, true);
      return;
    }
    if (zoomed) {
      show(view, false);
      return;
    }
    const [first, last] = [trail[0], trail[trail.length - 1]];
    if (!first || last.at - first.at < 10 || at - last.at > 60) {
      return;
    }
    const vx = (last.x - first.x) / (last.at - first.at);
    const vy = (last.y - first.y) / (last.at - first.at);
    const speed = Math.hypot(vx, vy);
    if (speed < SLOWEST) {
      return;
    }
    const { duration, distance } = glideOf(speed * 1000);
    const way = distance / speed;
    const began = performance.now();
    let gone = 0;
    const step = (now: number) => {
      const share = glideAt((now - began) / duration);
      const next = limitView(
        {
          zoom: view.zoom,
          scrollX: view.scrollX + (vx * way * (share - gone)) / view.zoom,
          scrollY: view.scrollY + (vy * way * (share - gone)) / view.zoom,
        },
        getLimits(),
        api.getAppState(),
      );
      const stopped =
        share > gone &&
        next.scrollX === view.scrollX &&
        next.scrollY === view.scrollY;
      gone = share;
      view = next;
      show(view, false);
      glide = stopped || share >= 1 ? 0 : requestAnimationFrame(step);
    };
    glide = requestAnimationFrame(step);
  };

  // ---- staying on the paper ----

  /** the stroke or shape being drawn, and its page */
  let drawing: {
    pointerId: number;
    page: Page;
    freehand: boolean;
    outside: boolean;
    last: Spot;
  } | null = null;

  const pageAt = ({ x, y }: Spot) =>
    getLimits().pages.find(
      (page) =>
        x >= page.x &&
        x <= page.x + page.width &&
        y >= page.y &&
        y <= page.y + page.height,
    );

  const moveTo = (event: PointerEvent, { x, y }: Spot) => {
    Object.defineProperty(event, "clientX", { value: x, configurable: true });
    Object.defineProperty(event, "clientY", { value: y, configurable: true });
  };

  /** Returns whether the editor is to hear of the event. */
  const keepOnPage = (event: PointerEvent): boolean => {
    if (!drawing) {
      return true;
    }
    const { page } = drawing;
    const { offsetLeft, offsetTop, scrollX, scrollY, zoom } = api.getAppState();
    const spot = toScene(event);
    const x = clamp(spot.x, page.x, page.x + page.width);
    const y = clamp(spot.y, page.y, page.y + page.height);
    const wasOutside = drawing.outside;
    drawing.outside = x !== spot.x || y !== spot.y;
    if (drawing.outside) {
      if (drawing.freehand && wasOutside) {
        // the ink ended at the edge, and goes on where the pen comes back
        if (event.type === "pointermove") {
          return false;
        }
        moveTo(event, drawing.last);
        return true;
      }
      moveTo(event, {
        x: (x + scrollX) * zoom.value + offsetLeft,
        y: (y + scrollY) * zoom.value + offsetTop,
      });
    }
    drawing.last = { x: event.clientX, y: event.clientY };
    return true;
  };

  // ---- events, before the editor gets them ----

  const onDown = (event: PointerEvent) => {
    stopGliding();
    followNow();
    if (!isCanvas(event.target)) {
      return;
    }
    const state = api.getAppState();
    const tool = state.activeTool.type;
    const isTouch = event.pointerType === "touch";
    // the main button only: a pen's button erases, a mouse's others scroll
    const page =
      event.button === 0 &&
      !state.viewModeEnabled &&
      !isOneOf(tool, NOT_DRAWING) &&
      // also ends the text being written, which isn't drawing
      !state.editingTextElement
        ? pageAt(toScene(event))
        : null;
    const beside = page === undefined;

    if (!isTouch) {
      penDown = event.pointerType === "pen";
      if (penDown) {
        moving = null;
        landed = null;
      }
      if (beside) {
        event.stopPropagation();
      }
    } else {
      if (penDown) {
        return;
      }
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (hidden.size || (beside && fingers.size === 1)) {
        hidden.add(event.pointerId);
        event.stopPropagation();
      }
      if (moving) {
        regrip();
      } else if (fingers.size > 1) {
        startMoving();
      } else if (
        beside ||
        tool === "hand" ||
        state.viewModeEnabled ||
        (state.penMode && !isOneOf(tool, FINGER_TOOLS))
      ) {
        if (getLimits().locked) {
          hidden.add(event.pointerId);
          event.stopPropagation();
        } else {
          landed = { x: event.clientX, y: event.clientY };
        }
      }
    }
    drawing =
      page && !moving
        ? {
            pointerId: event.pointerId,
            page,
            freehand: tool === "freedraw" || tool === "autoshape",
            outside: false,
            last: { x: event.clientX, y: event.clientY },
          }
        : null;
  };

  const onMove = (event: PointerEvent) => {
    const finger = fingers.get(event.pointerId);
    if (finger) {
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (
        landed &&
        Math.hypot(event.clientX - landed.x, event.clientY - landed.y) > TAP
      ) {
        startMoving();
      }
      if (moving) {
        followSoon(event.timeStamp);
      }
      if (moving || landed || hidden.has(event.pointerId)) {
        event.stopPropagation();
        return;
      }
    }
    if (event.pointerId === drawing?.pointerId && !keepOnPage(event)) {
      event.stopPropagation();
    }
  };

  const onUp = (event: PointerEvent) => {
    if (event.pointerType !== "touch") {
      penDown = false;
    }
    if (event.pointerId === drawing?.pointerId) {
      keepOnPage(event);
      drawing = null;
    }
    if (hidden.delete(event.pointerId)) {
      event.stopPropagation();
    }
    followNow();
    if (fingers.delete(event.pointerId)) {
      if (fingers.size) {
        regrip();
      } else {
        landed = null;
        letGo(event.timeStamp, event.type === "pointercancel");
      }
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
  window.addEventListener("wheel", stopGliding, true);
  return () => {
    cancelAnimationFrame(following);
    stopGliding();
    for (const [type, listener] of listeners) {
      window.removeEventListener(type, listener, true);
    }
    window.removeEventListener("wheel", stopGliding, true);
  };
};
