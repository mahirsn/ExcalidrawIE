/**
 * The light of a drawing at rest, on a canvas above it: a thing that is
 * dragged with the editor's own tools bends the rays at once. Nothing of it
 * is in the document. Light stays in its frame, and out of the others.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { isLit, watchLit } from "./lit";
import { readOptics } from "./model";
import { paintLight } from "./paint";
import { thingsOf, trace } from "./trace";

import type { Light, Thing } from "./trace";

type World = { things: Thing[]; light: Light };

export const openLight = (
  api: ExcalidrawImperativeAPI,
  container: HTMLElement,
) => {
  const canvas = document.createElement("canvas");
  canvas.className = "mms-light-stage";
  const painter = canvas.getContext("2d");
  let frame = 0;
  let shown = "";
  /** by frame, with what it was reckoned from */
  let worlds = new Map<string | null, World & { key: string }>();

  const draw = () => {
    frame = 0;
    const elements = api.getSceneElements();
    const byFrame = new Map<string | null, ExcalidrawElement[]>();
    for (const element of elements) {
      if (readOptics(element) && !isLit(element.frameId)) {
        const own = byFrame.get(element.frameId) ?? [];
        byFrame.set(element.frameId, own);
        own.push(element);
      }
    }
    for (const [id, own] of byFrame) {
      if (!own.some((element) => readOptics(element)?.is === "source")) {
        byFrame.delete(id);
      }
    }
    if (!byFrame.size || !painter) {
      canvas.remove();
      worlds.clear();
      shown = "";
      return;
    }
    if (!canvas.isConnected) {
      container.append(canvas);
    }
    const { width, height, scrollX, scrollY, zoom, theme } = api.getAppState();
    const next: typeof worlds = new Map();
    for (const [id, own] of byFrame) {
      const key = own
        .map((element) => `${element.id}${element.versionNonce}`)
        .join();
      const before = worlds.get(id);
      const things = before?.key === key ? before.things : thingsOf(own);
      next.set(id, {
        ...{ key, things },
        light: before?.key === key ? before.light : trace(things),
      });
    }
    worlds = next;
    const frames = new Map(
      elements.flatMap((element) =>
        byFrame.has(element.id) ? [[element.id, element] as const] : [],
      ),
    );
    const now = JSON.stringify([
      ...[width, height, scrollX, scrollY, zoom.value, theme],
      ...[...worlds].map(([id, { key }]) => [
        key,
        frames.get(id ?? "")?.versionNonce,
      ]),
    ]);
    if (now === shown) {
      return;
    }
    shown = now;
    const ratio = window.devicePixelRatio;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const unit = zoom.value * ratio;
    for (const [id, { things, light }] of worlds) {
      painter.save();
      painter.setTransform(unit, 0, 0, unit, scrollX * unit, scrollY * unit);
      const own = frames.get(id ?? "");
      if (own) {
        painter.beginPath();
        painter.rect(own.x, own.y, own.width, own.height);
        painter.clip();
      }
      paintLight(painter, things, light, zoom.value, theme === "dark");
      painter.restore();
    }
  };
  const ask = () => {
    frame ||= requestAnimationFrame(draw);
  };
  const unhear = [api.onChange(ask), watchLit(ask)];
  ask();
  return () => {
    unhear.forEach((stop) => stop());
    cancelAnimationFrame(frame);
    canvas.remove();
  };
};
