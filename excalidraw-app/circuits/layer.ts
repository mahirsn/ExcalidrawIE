/**
 * The two ends of the parts of a circuit at rest, on a canvas above the
 * drawing, while somebody draws or moves what may touch them. What is marked
 * as touched is what the circuit is reckoned with, not what looks near.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { isLit, watchLit } from "../optics/lit";
import { paintShapes } from "../scenes/look";

import { drawEnds } from "./draw";
import { readCircuit } from "./model";
import { createCircuit, isWire, metalsOf } from "./scene";

import type { Shape } from "../scenes/shapes";

const DRAWN = ["line", "arrow", "rectangle", "ellipse", "diamond"];

export const openEnds = (
  api: ExcalidrawImperativeAPI,
  container: HTMLElement,
) => {
  const canvas = document.createElement("canvas");
  canvas.className = "mms-circuit-stage";
  const painter = canvas.getContext("2d");
  let frame = 0;
  let shown = "";
  let found = { key: "", shapes: [] as Shape[] };

  /** The things among which something is being connected, if there are any. */
  const among = () => {
    const { newElement, multiElement, selectedElementIds } = api.getAppState();
    const elements = api.getSceneElements();
    const drawn = newElement ?? multiElement;
    const own =
      drawn && DRAWN.includes(drawn.type)
        ? elements.find(({ id }) => id === drawn.id) ?? drawn
        : elements.find(
            (element) =>
              selectedElementIds[element.id] &&
              (readCircuit(element) ||
                isWire(element) ||
                metalsOf([element]).size),
          );
    if (!own || isLit(own.frameId)) {
      return null;
    }
    const things = elements.filter(({ frameId }) => frameId === own.frameId);
    return things.some(readCircuit) ? { frame: own.frameId, things } : null;
  };

  const draw = () => {
    frame = 0;
    const work = among();
    if (!work || !painter) {
      canvas.remove();
      shown = "";
      return;
    }
    const { width, height, scrollX, scrollY, zoom, theme } = api.getAppState();
    const { things } = work;
    const versions = things.map(
      (element: ExcalidrawElement) => `${element.id}${element.versionNonce}`,
    );
    const key = [zoom.value, ...versions].join();
    if (found.key !== key) {
      const circuit = createCircuit(things, () => undefined);
      const parts = circuit?.view().parts ?? [];
      found = { key, shapes: drawEnds(parts, 1.4 / zoom.value) };
    }
    if (!canvas.isConnected) {
      container.append(canvas);
    }
    const now = [key, width, height, scrollX, scrollY, theme].join();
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
    painter.setTransform(unit, 0, 0, unit, scrollX * unit, scrollY * unit);
    paintShapes(painter, found.shapes, theme === "dark");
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
