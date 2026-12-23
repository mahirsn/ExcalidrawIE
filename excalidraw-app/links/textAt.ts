/** What was typed at a point of the canvas. */
import { getFontString } from "@excalidraw/common";

import type { ExcalidrawTextElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { findLinks, unwrap } from "./textLinks";

let pen: CanvasRenderingContext2D | null = null;

/** The letter of the wrapped text at a point of the canvas, or -1. */
const letterUnder = (element: ExcalidrawTextElement, x: number, y: number) => {
  const { width, height, angle, fontSize, lineHeight, textAlign } = element;
  const [cx, cy] = [element.x + width / 2, element.y + height / 2];
  const [cos, sin] = [Math.cos(-angle), Math.sin(-angle)];
  const left = cos * (x - cx) - sin * (y - cy) + width / 2;
  const top = sin * (x - cx) + cos * (y - cy) + height / 2;
  if (left < 0 || left > width || top < 0 || top > height) {
    return -1;
  }
  const lines = element.text.split("\n");
  const row = Math.floor(top / (fontSize * lineHeight));
  const line = lines[row];
  if (!line) {
    return -1;
  }
  pen ??= document.createElement("canvas").getContext("2d")!;
  pen.font = getFontString(element);
  const free = width - pen.measureText(line).width;
  const start =
    textAlign === "center" ? free / 2 : textAlign === "right" ? free : 0;
  const before = lines.slice(0, row).join("\n").length + (row ? 1 : 0);
  for (let i = 0; i < line.length; i++) {
    if (left - start < pen.measureText(line.slice(0, i + 1)).width) {
      return left < start || /\s/.test(line[i]) ? -1 : before + i;
    }
  }
  return -1;
};

/** The typed text a finger means at a point of the canvas. */
export const textUnder = (api: ExcalidrawImperativeAPI, x: number, y: number) =>
  api
    .getSceneElements()
    .findLast(
      (element): element is typeof element & ExcalidrawTextElement =>
        element.type === "text" && letterUnder(element, x, y) >= 0,
    );

export const linkUnder = (
  api: ExcalidrawImperativeAPI,
  x: number,
  y: number,
) => {
  const element = textUnder(api, x, y);
  if (!element) {
    return null;
  }
  const at = unwrap(
    element.text,
    letterUnder(element, x, y),
    element.originalText,
  );
  return (
    findLinks(element.originalText).find(
      ({ from, to }) => at >= from && at < to,
    )?.url ?? null
  );
};
