/**
 * Shows drawn things moving. The document stays as it is: they are hidden in
 * the editor for as long, and a picture of them moves on a canvas above, so
 * no frame is stored, shared or put in the history.
 */
import { exportScene, getCommonBounds } from "@excalidraw/excalidraw";

import type { NonDeletedExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import type { Swing } from "./engine";
import type { Pendulum } from "./pendulum";

/** a finger may miss the ball by this much, in screen pixels */
const MISS = 14;
/** the speed it is let go with is that of its last moments, in ms */
const LAST = 80;
/** radians in a second: faster is a slip of the finger */
const FASTEST = 12;
/** the picture is drawn anew when it is enlarged by more than this */
const BLURRED = 1.4;
/** larger would take too much memory, in pixels */
const LARGEST = 4096;

type Picture = {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  /** in a unit of the drawing */
  pixels: number;
  /** what it was taken for: at its largest it has fewer pixels */
  scale: number;
  theme: string;
};

const takePicture = async (
  api: ExcalidrawImperativeAPI,
  elements: readonly NonDeletedExcalidrawElement[],
  wanted: number,
): Promise<Picture> => {
  const { theme } = api.getAppState();
  const [x1, y1, x2, y2] = getCommonBounds(elements);
  // thick ink goes beyond its points
  const padding =
    10 + 3 * Math.max(...elements.map(({ strokeWidth }) => strokeWidth));
  const size = Math.max(x2 - x1, y2 - y1) + 2 * padding;
  const pixels = Math.min(wanted, LARGEST / size);
  const canvas = await exportScene({
    type: "canvas",
    data: { elements, files: api.getFiles() },
    config: { theme, canvasBackgroundColor: false, padding, scale: pixels },
  });
  return {
    canvas,
    x: x1 - padding,
    y: y1 - padding,
    pixels,
    scale: wanted,
    theme,
  };
};

export type Stage = {
  setPlaying(playing: boolean): void;
  reset(): void;
  close(): void;
};

/** `onEnd`: what is played was changed or deleted, by whoever. */
export const openStage = async (
  api: ExcalidrawImperativeAPI,
  container: HTMLElement,
  { ids, pivot, ball, radius }: Pendulum,
  swing: Swing,
  onEnd: () => void,
): Promise<Stage> => {
  const find = () =>
    api.getSceneElements().filter(({ id }) => ids.includes(id));
  const versionOf = () =>
    find()
      .map(({ id, versionNonce }) => `${id}${versionNonce}`)
      .join();
  const elements = find();
  const version = versionOf();
  const wantedScale = () =>
    Math.max(1, api.getAppState().zoom.value) * window.devicePixelRatio;

  let picture = await takePicture(api, elements, wantedScale());
  let taking = false;
  let playing = true;
  let closed = false;
  let frame = 0;
  let before = performance.now();
  let held: {
    pointer: number;
    /** between the finger and the string */
    apart: number;
    path: { at: number; angle: number }[];
  } | null = null;

  const canvas = document.createElement("canvas");
  canvas.className = "mms-physics-stage";
  const context = canvas.getContext("2d");
  const drawn = Math.atan2(ball[1] - pivot[1], ball[0] - pivot[0]);
  const long = Math.hypot(ball[0] - pivot[0], ball[1] - pivot[1]);

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    if (playing && !held) {
      swing.advance((now - before) / 1000);
    }
    before = now;
    const { width, height, scrollX, scrollY, zoom, theme } = api.getAppState();
    const ratio = window.devicePixelRatio;
    if (
      canvas.width !== Math.round(width * ratio) ||
      canvas.height !== Math.round(height * ratio)
    ) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    if (
      !taking &&
      (theme !== picture.theme || wantedScale() > picture.scale * BLURRED)
    ) {
      taking = true;
      takePicture(api, elements, wantedScale())
        .then((next) => {
          picture = next;
        })
        .catch(() => {})
        .finally(() => {
          taking = false;
        });
    }
    if (!context) {
      return;
    }
    const unit = zoom.value * ratio;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.setTransform(
      unit,
      0,
      0,
      unit,
      (pivot[0] + scrollX) * unit,
      (pivot[1] + scrollY) * unit,
    );
    context.rotate(swing.angle);
    context.drawImage(
      picture.canvas,
      picture.x - pivot[0],
      picture.y - pivot[1],
      picture.canvas.width / picture.pixels,
      picture.canvas.height / picture.pixels,
    );
  };

  /** Where a finger is, seen from the pivot. */
  const place = ({ clientX, clientY }: PointerEvent) => {
    const { offsetLeft, offsetTop, scrollX, scrollY, zoom } = api.getAppState();
    return [
      (clientX - offsetLeft) / zoom.value - scrollX - pivot[0],
      (clientY - offsetTop) / zoom.value - scrollY - pivot[1],
    ] as const;
  };
  const stop = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const onDown = (event: PointerEvent) => {
    if (held) {
      // another finger, while one holds the ball
      if (event.target instanceof HTMLCanvasElement) {
        stop(event);
      }
      return;
    }
    if (
      event.button !== 0 ||
      !(event.target instanceof HTMLCanvasElement) ||
      !container.contains(event.target)
    ) {
      return;
    }
    const [x, y] = place(event);
    const at = drawn + swing.angle;
    const away = Math.hypot(x - long * Math.cos(at), y - long * Math.sin(at));
    if (away > radius + MISS / api.getAppState().zoom.value) {
      return;
    }
    stop(event);
    held = {
      pointer: event.pointerId,
      apart: Math.atan2(y, x) - swing.angle,
      path: [{ at: event.timeStamp, angle: swing.angle }],
    };
    swing.set(swing.angle, 0);
  };
  const onMove = (event: PointerEvent) => {
    if (held?.pointer !== event.pointerId) {
      return;
    }
    stop(event);
    const [x, y] = place(event);
    const turned = Math.atan2(y, x) - held.apart - swing.angle;
    // the short way round
    const angle = swing.angle + Math.atan2(Math.sin(turned), Math.cos(turned));
    swing.set(angle, 0);
    held.path.push({ at: event.timeStamp, angle });
  };
  const onUp = (event: PointerEvent) => {
    if (held?.pointer !== event.pointerId) {
      return;
    }
    stop(event);
    const last = held.path.filter(({ at }) => event.timeStamp - at < LAST);
    held = null;
    if (last.length > 1) {
      const [from, to] = [last[0], last[last.length - 1]];
      const speed =
        (to.angle - from.angle) / Math.max(0.016, (to.at - from.at) / 1000);
      swing.set(to.angle, Math.max(-FASTEST, Math.min(FASTEST, speed)));
    }
  };
  const whileHeld = (event: Event) => {
    if (held) {
      stop(event);
    }
  };
  const listeners = [
    ["pointerdown", onDown],
    ["pointermove", onMove],
    ["pointerup", onUp],
    ["pointercancel", onUp],
    // what the browser and the resting finger make of it
    ["touchstart", whileHeld],
    ["touchmove", whileHeld],
    ["contextmenu", whileHeld],
  ] as const;
  for (const [type, listener] of listeners) {
    window.addEventListener(type, listener as EventListener, {
      capture: true,
      passive: false,
    });
  }

  const close = () => {
    if (closed) {
      return;
    }
    closed = true;
    cancelAnimationFrame(frame);
    unwatch();
    for (const [type, listener] of listeners) {
      window.removeEventListener(type, listener as EventListener, true);
    }
    api.setElementRenderOverrides(null);
    canvas.remove();
  };
  const unwatch = api.onChange(() => {
    if (versionOf() !== version) {
      close();
      onEnd();
    }
  });

  container.append(canvas);
  api.setElementRenderOverrides(
    new Map(ids.map((id) => [id, { opacity: 0 }] as const)),
  );
  frame = requestAnimationFrame(draw);
  return {
    setPlaying: (next) => {
      playing = next;
    },
    reset: () => {
      held = null;
      swing.set(0, 0);
    },
    close,
  };
};
