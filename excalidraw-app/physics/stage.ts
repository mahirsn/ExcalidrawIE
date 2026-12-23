/**
 * Shows drawn things moving. The document stays as it is: they are hidden in
 * the editor for as long, and pictures of them move on a canvas above, so
 * no frame is stored, shared or put in the history.
 */
import {
  applyDarkModeFilter,
  exportScene,
  getCommonBounds,
} from "@excalidraw/excalidraw";

import type { NonDeletedExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import type { Motion } from "./engine";
import type { XY } from "./scene";

/** a finger may miss a thing by this much, in screen pixels */
const MISS = 14;
/** the pictures are drawn anew when enlarged by more than this */
const BLURRED = 1.4;
/** larger would take too much memory, in pixels */
const LARGEST = 4096;
/** how long a trail is, in moments */
const TRAIL = 600;
/** an arrow is as long as the way of this time, in seconds */
const AHEAD = 0.25;
const ARROW = "#1971c2";

type Picture = {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
};

const takePicture = async (
  api: ExcalidrawImperativeAPI,
  elements: readonly NonDeletedExcalidrawElement[],
  theme: "light" | "dark",
  wanted: number,
): Promise<Picture> => {
  const [x1, y1, x2, y2] = getCommonBounds(elements);
  // thick ink goes beyond its points
  const padding =
    10 + 3 * Math.max(...elements.map(({ strokeWidth }) => strokeWidth));
  const size = Math.max(x2 - x1, y2 - y1) + 2 * padding;
  const scale = Math.min(wanted, LARGEST / size);
  const canvas = await exportScene({
    type: "canvas",
    data: { elements, files: api.getFiles() },
    config: { theme, canvasBackgroundColor: false, padding, scale },
  });
  return {
    canvas,
    x: x1 - padding,
    y: y1 - padding,
    width: canvas.width / scale,
    height: canvas.height / scale,
  };
};

export type Stage = {
  setPlaying(playing: boolean): void;
  show(what: "trails" | "arrows", shown: boolean): void;
  reset(): void;
  close(): void;
};

export const openStage = async (
  api: ExcalidrawImperativeAPI,
  container: HTMLElement,
  motion: Motion,
  {
    onEnd,
    onPull,
  }: {
    /** what is played was changed or deleted, by whoever */
    onEnd: () => void;
    /** something was taken: it plays from then on */
    onPull: () => void;
  },
): Promise<Stage> => {
  const ids = new Set(motion.parts.flatMap((part) => part.ids));
  const find = () => api.getSceneElements().filter(({ id }) => ids.has(id));
  const versionOf = () =>
    find()
      .map(({ id, versionNonce }) => `${id}${versionNonce}`)
      .join();
  const elements = find();
  const version = versionOf();
  const place = new Map(elements.map(({ id }, i) => [id, i]));
  const parts = [...motion.parts].sort(
    (a, b) => place.get(a.ids[0])! - place.get(b.ids[0])!,
  );
  const wantedScale = () =>
    Math.max(1, api.getAppState().zoom.value) * window.devicePixelRatio;
  const takePictures = async () => {
    const { theme } = api.getAppState();
    const scale = wantedScale();
    const pictures = await Promise.all(
      parts.map((part) =>
        takePicture(
          api,
          elements.filter(({ id }) => part.ids.includes(id)),
          theme,
          scale,
        ),
      ),
    );
    return { theme, scale, pictures };
  };

  let taken = await takePictures();
  let taking = false;
  let playing = true;
  let closed = false;
  let frame = 0;
  let before = performance.now();
  /** the finger that has something */
  let held: number | null = null;
  const shown = { trails: false, arrows: false };
  const colors = motion.bodies.map(
    ({ ids: [id] }) => elements[place.get(id)!].strokeColor,
  );
  let trails: XY[][] = colors.map(() => []);

  const canvas = document.createElement("canvas");
  canvas.className = "mms-physics-stage";
  const context = canvas.getContext("2d");

  const drawTrails = (
    painter: CanvasRenderingContext2D,
    unit: number,
    dark: boolean,
  ) => {
    painter.lineWidth = 1.5 / unit;
    painter.globalAlpha = 0.5;
    trails.forEach((trail, i) => {
      painter.strokeStyle = dark ? applyDarkModeFilter(colors[i]) : colors[i];
      painter.beginPath();
      for (const [x, y] of trail) {
        painter.lineTo(x, y);
      }
      painter.stroke();
    });
    painter.globalAlpha = 1;
  };
  const drawArrows = (
    painter: CanvasRenderingContext2D,
    unit: number,
    dark: boolean,
  ) => {
    painter.lineWidth = 2.5 / unit;
    painter.strokeStyle = dark ? applyDarkModeFilter(ARROW) : ARROW;
    for (const { at, speed } of motion.bodies) {
      const [x, y] = at();
      const [dx, dy] = speed().map((part) => part * AHEAD);
      const long = Math.hypot(dx, dy);
      if (long < 4 / unit) {
        continue;
      }
      const tip = Math.min(10 / unit, long / 2) / long;
      const [tx, ty] = [x + dx, y + dy];
      painter.beginPath();
      painter.moveTo(x, y);
      painter.lineTo(tx, ty);
      painter.moveTo(tx - (dx - dy * 0.6) * tip, ty - (dy + dx * 0.6) * tip);
      painter.lineTo(tx, ty);
      painter.lineTo(tx - (dx + dy * 0.6) * tip, ty - (dy - dx * 0.6) * tip);
      painter.stroke();
    }
  };

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    if (playing) {
      motion.advance((now - before) / 1000);
      if (shown.trails) {
        motion.bodies.forEach(({ at }, i) => {
          trails[i].push(at());
          if (trails[i].length > TRAIL) {
            trails[i].shift();
          }
        });
      }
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
      (theme !== taken.theme || wantedScale() > taken.scale * BLURRED)
    ) {
      taking = true;
      takePictures()
        .then((next) => {
          taken = next;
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
    const toView = () =>
      context.setTransform(unit, 0, 0, unit, scrollX * unit, scrollY * unit);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineCap = "round";
    context.lineJoin = "round";
    toView();
    if (shown.trails) {
      drawTrails(context, zoom.value, theme === "dark");
    }
    parts.forEach((part, i) => {
      const picture = taken.pictures[i];
      toView();
      context.transform(...part.matrix());
      context.drawImage(
        picture.canvas,
        picture.x,
        picture.y,
        picture.width,
        picture.height,
      );
    });
    if (shown.arrows) {
      toView();
      drawArrows(context, zoom.value, theme === "dark");
    }
  };

  const pointOf = ({ clientX, clientY }: PointerEvent): XY => {
    const { offsetLeft, offsetTop, scrollX, scrollY, zoom } = api.getAppState();
    return [
      (clientX - offsetLeft) / zoom.value - scrollX,
      (clientY - offsetTop) / zoom.value - scrollY,
    ];
  };
  const stop = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const onDown = (event: PointerEvent) => {
    if (
      !(event.target instanceof HTMLCanvasElement) ||
      !container.contains(event.target)
    ) {
      return;
    }
    if (held !== null) {
      // another finger, while one has something
      stop(event);
    } else if (
      event.button === 0 &&
      motion.grab(pointOf(event), MISS / api.getAppState().zoom.value)
    ) {
      stop(event);
      held = event.pointerId;
      playing = true;
      onPull();
    }
  };
  const onMove = (event: PointerEvent) => {
    if (held === event.pointerId) {
      stop(event);
      motion.pull(pointOf(event));
    }
  };
  const onUp = (event: PointerEvent) => {
    if (held === event.pointerId) {
      stop(event);
      held = null;
      motion.release();
    }
  };
  const whileHeld = (event: Event) => {
    if (held !== null) {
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
    new Map([...ids].map((id) => [id, { opacity: 0 }] as const)),
  );
  frame = requestAnimationFrame(draw);
  return {
    setPlaying: (next) => {
      playing = next;
    },
    show: (what, next) => {
      shown[what] = next;
      if (what === "trails") {
        trails = colors.map(() => []);
      }
    },
    reset: () => {
      held = null;
      motion.reset();
      trails = colors.map(() => []);
    },
    close,
  };
};
