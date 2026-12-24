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

import { hearPointersFirst, keepEvent as stop } from "../firstPointer";
import { overrideRender } from "../renderOverrides";

import { isWithin } from "./fluid";
import { paintRope } from "./pulley";
import { lineAt, partsOf } from "./scene";

import type { Motion } from "./engine";
import type { Scene, XY } from "./scene";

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
const PICKED = "#6965db";
const ARROW = "#1971c2";
/** a tap moves less than this, in screen pixels */
const STILL = 6;

export type Picture = {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
};

export const takePicture = async (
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
  pick(id: string | null): void;
  show(what: "trails" | "arrows", shown: boolean): void;
  reset(): void;
  close(): void;
};

export const openStage = async (
  api: ExcalidrawImperativeAPI,
  container: HTMLElement,
  scene: Scene,
  motion: Motion,
  {
    onEnd,
    onPull,
    onPick,
  }: {
    /** what is played was changed or deleted, by whoever */
    onEnd: () => void;
    /** something was taken: it plays from then on */
    onPull: () => void;
    /** something was tapped, or nothing */
    onPick: (id: string | null) => void;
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
  /** the finger that has something, or taps a line */
  let held: {
    pointer: number;
    id: string;
    from: XY;
    moved: boolean;
    body: boolean;
  } | null = null;
  let picked: string | null = null;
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

  /** A band around what was tapped, where it is now. */
  const drawPicked = (
    painter: CanvasRenderingContext2D,
    unit: number,
    toView: () => void,
  ) => {
    const fluid = [...(scene.fluids ?? []), ...(scene.fields ?? [])].find(
      ({ id }) => id === picked,
    );
    const line =
      fluid?.points ??
      scene.links.find(({ id }) => id === picked)?.path ??
      scene.grounds.find(({ id }) => id === picked)?.points;
    const body = scene.bodies.find(({ ids: [id] }) => id === picked);
    toView();
    painter.beginPath();
    const part = parts.find(({ ids: [id] }) => id === picked);
    const way = part?.path?.();
    if (part && !way) {
      painter.transform(...part.matrix());
    }
    for (const [x, y] of way ?? line ?? []) {
      painter.lineTo(x, y);
    }
    if (body) {
      for (const { middle, radius, corners } of partsOf(body)) {
        const [x, y] = middle;
        if (radius !== null) {
          painter.moveTo(x + radius, y);
          painter.arc(x, y, radius, 0, 2 * Math.PI);
        }
        corners.forEach((corner, i) =>
          painter[i ? "lineTo" : "moveTo"](x + corner[0], y + corner[1]),
        );
        painter.closePath();
      }
    }
    if (fluid || scene.grounds.find(({ id }) => id === picked)?.closed) {
      painter.closePath();
    }
    painter.lineWidth = (10 * window.devicePixelRatio) / unit;
    painter.globalAlpha = 0.3;
    painter.strokeStyle = PICKED;
    painter.stroke();
    painter.globalAlpha = 1;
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
      if (part.path) {
        paintRope(
          context,
          part.path(),
          elements.find(({ id }) => id === part.ids[0])!,
          (color) => (theme === "dark" ? applyDarkModeFilter(color) : color),
          part.nails,
        );
        return;
      }
      context.transform(...part.matrix());
      context.drawImage(
        picture.canvas,
        picture.x,
        picture.y,
        picture.width,
        picture.height,
      );
    });
    if (picked) {
      drawPicked(context, unit, toView);
    }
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

  const pick = (id: string | null) => {
    picked = id;
    onPick(id);
  };
  /** A rod may have moved since it was drawn: the tap goes back with it. */
  const tapped = (point: XY, miss: number) => {
    for (const link of scene.links) {
      const part = parts.find(({ ids: [id] }) => id === link.id)!;
      if (part.path) {
        const path = [...part.path()];
        if (
          lineAt(
            { bodies: [], links: [{ ...link, path }], grounds: [] },
            point,
            miss,
          )
        ) {
          return link.id;
        }
        continue;
      }
      const drawn = new DOMMatrix([...part.matrix()])
        .inverse()
        .transformPoint(new DOMPoint(...point));
      const only = { bodies: [], links: [link], grounds: [] };
      if (lineAt(only, [drawn.x, drawn.y], miss)) {
        return link.id;
      }
    }
    return (
      lineAt({ ...scene, links: [] }, point, miss) ??
      // a liquid is there all over
      scene.fluids?.find(({ points }) => isWithin(point, points))?.id ??
      scene.fields?.find(({ points }) => isWithin(point, points))?.id ??
      null
    );
  };
  const onDown = (event: PointerEvent) => {
    if (
      !(event.target instanceof HTMLCanvasElement) ||
      !container.contains(event.target)
    ) {
      return;
    }
    if (held) {
      // another finger, while one has something
      stop(event);
      return;
    }
    if (event.button !== 0) {
      return;
    }
    const point = pointOf(event);
    const miss = MISS / api.getAppState().zoom.value;
    const body = motion.grab(point, miss);
    const id = body === null ? tapped(point, miss) : motion.bodies[body].ids[0];
    if (id) {
      stop(event);
      held = {
        pointer: event.pointerId,
        id,
        from: [event.clientX, event.clientY],
        moved: false,
        body: body !== null,
      };
    } else {
      pick(null);
    }
  };
  const onMove = (event: PointerEvent) => {
    if (held?.pointer !== event.pointerId) {
      return;
    }
    stop(event);
    const [x, y] = held.from;
    if (
      !held.moved &&
      Math.hypot(event.clientX - x, event.clientY - y) > STILL
    ) {
      held.moved = true;
      if (held.body && !playing) {
        playing = true;
        onPull();
      }
    }
    if (held.body && held.moved) {
      motion.pull(pointOf(event));
    }
  };
  const onUp = (event: PointerEvent) => {
    if (held?.pointer !== event.pointerId) {
      return;
    }
    stop(event);
    const { id, moved } = held;
    held = null;
    motion.release();
    if (!moved && event.type === "pointerup") {
      pick(id);
    }
  };
  const whileHeld = (event: Event) => {
    if (held) {
      stop(event);
    }
  };
  const unhear = hearPointersFirst({
    onDown,
    onMove,
    onUp,
    onOther: whileHeld,
  });

  const close = () => {
    if (closed) {
      return;
    }
    closed = true;
    cancelAnimationFrame(frame);
    unwatch();
    unhear();
    overrideRender(api, "physics", null);
    canvas.remove();
  };
  const unwatch = api.onChange(() => {
    if (versionOf() !== version) {
      close();
      onEnd();
    }
  });

  container.append(canvas);
  overrideRender(
    api,
    "physics",
    new Map([...ids].map((id) => [id, { opacity: 0 }] as const)),
  );
  frame = requestAnimationFrame(draw);
  return {
    setPlaying: (next) => {
      playing = next;
    },
    pick: (id) => {
      picked = id;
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
