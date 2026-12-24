/**
 * Ink on pages and simulations, which lie below the canvas. The editor paints
 * its paper into the canvas, as opaque as the ink: while something is below,
 * the paper is left out and lies there as a sheet of its own. So a pen covers
 * what it writes on, and only the highlighter lets it through: that is drawn
 * on a second canvas, between the pages and the ink, which is multiplied.
 */
import { elementWithCanvasCache } from "@excalidraw/element/renderCache";

import type {
  ExcalidrawElement,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";
import type { AppState } from "@excalidraw/excalidraw/types";

import { isHighlighter } from "../pens/pens";

import { isPaperClear } from "./clearPaper";

type Editor = {
  elements: () => readonly NonDeletedExcalidrawElement[];
  state: () => Readonly<AppState>;
};
type Box = { x: number; y: number; width: number; height: number };

/** The box around a rectangle that was turned and moved, in whole pixels. */
export const boxOf = (
  { a, b, c, d, e, f }: Pick<DOMMatrix, "a" | "b" | "c" | "d" | "e" | "f">,
  [x, y, width, height]: readonly number[],
  most: { width: number; height: number },
): Box | null => {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const px of [x, x + width]) {
    for (const py of [y, y + height]) {
      xs.push(a * px + c * py + e);
      ys.push(b * px + d * py + f);
    }
  }
  const left = Math.max(0, Math.floor(Math.min(...xs)));
  const top = Math.max(0, Math.floor(Math.min(...ys)));
  const right = Math.min(most.width, Math.ceil(Math.max(...xs)));
  const bottom = Math.min(most.height, Math.ceil(Math.max(...ys)));
  return right > left && bottom > top
    ? { x: left, y: top, width: right - left, height: bottom - top }
    : null;
};

/** Returns how to take it back. */
export const layInk = (
  container: HTMLElement,
  canvas: HTMLCanvasElement,
  editor: Editor,
) => {
  const ctx = canvas.getContext("2d")!;
  const own = {
    fillRect: ctx.fillRect.bind(ctx),
    clearRect: ctx.clearRect.bind(ctx),
    drawImage: ctx.drawImage.bind(ctx) as (...args: any[]) => void,
    getImageData: ctx.getImageData.bind(ctx),
  };
  const paper = document.createElement("div");
  paper.className = "mms-ink-paper";
  const marks = document.createElement("canvas");
  marks.className = "mms-ink-marks";
  const marker = marks.getContext("2d")!;
  const part = document.createElement("canvas");
  const cut = part.getContext("2d")!;
  let isMarked = false;
  let color = "";

  /** what the editor has painted each stroke on, for the highlighter's */
  const strokes = new WeakMap<CanvasImageSource, ExcalidrawElement>();
  const others = new WeakSet<CanvasImageSource>();
  let known: readonly ExcalidrawElement[] = [];
  let highlighters: ExcalidrawElement[] = [];
  const learn = () => {
    for (const element of highlighters) {
      const image = elementWithCanvasCache.get(element as any)?.canvas;
      if (image) {
        strokes.set(image, element);
      }
    }
  };
  const strokeOn = (image: CanvasImageSource) => {
    const elements = editor.elements();
    if (elements !== known) {
      known = elements;
      highlighters = elements.filter(isHighlighter);
      learn();
    }
    if (!highlighters.length) {
      return undefined;
    }
    if (!strokes.has(image) && !others.has(image)) {
      learn();
      if (!strokes.has(image)) {
        others.add(image);
      }
    }
    return strokes.get(image);
  };

  /** Whether a call is for the whole canvas: only the editor's paper is. */
  const isWhole = (x: number, y: number, width: number, height: number) => {
    const { a, b, c, d, e, f } = ctx.getTransform();
    return (
      !(x || y || b || c || e || f) &&
      Math.abs(width * a - canvas.width) < 1 &&
      Math.abs(height * d - canvas.height) < 1
    );
  };
  const dye = (next: string) => {
    if (color !== next) {
      color = next;
      paper.style.background = next;
    }
  };
  /** A new frame begins. */
  const begin = () => {
    if (marks.width !== canvas.width || marks.height !== canvas.height) {
      // nothing is held for them until there are some
      marks.width = isMarked ? canvas.width : 0;
      marks.height = isMarked ? canvas.height : 0;
    } else if (isMarked) {
      marker.setTransform(1, 0, 0, 1, 0, 0);
      marker.clearRect(0, 0, marks.width, marks.height);
    }
    isMarked = false;
  };

  const mark = (
    element: ExcalidrawElement,
    image: HTMLCanvasElement,
    x: number,
    y: number,
    width: number,
    height: number,
  ) => {
    const transform = ctx.getTransform();
    const box = boxOf(transform, [x, y, width, height], canvas);
    if (!box) {
      return;
    }
    if (!isMarked) {
      isMarked = true;
      if (marks.width !== canvas.width || marks.height !== canvas.height) {
        marks.width = canvas.width;
        marks.height = canvas.height;
      }
      marks.style.width = canvas.style.width;
      marks.style.height = canvas.style.height;
    }
    const { scrollX, scrollY, zoom, frameRendering, theme } = editor.state();
    const mixing = theme === "dark" ? "screen" : "multiply";
    const frame =
      element.frameId && frameRendering.enabled && frameRendering.clip
        ? known.find(({ id }) => id === element.frameId)
        : null;
    marker.save();
    if (frame) {
      const scale = (canvas.width / canvas.clientWidth || 1) * zoom.value;
      marker.setTransform(scale, 0, 0, scale, 0, 0);
      marker.beginPath();
      marker.rect(
        frame.x + scrollX,
        frame.y + scrollY,
        frame.width,
        frame.height,
      );
      marker.clip();
    }
    marker.setTransform(transform);
    marker.globalAlpha = ctx.globalAlpha;
    marker.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
    marker.globalCompositeOperation = mixing;
    marker.drawImage(image, x, y, width, height);
    marker.restore();

    // where there is ink already, it goes over that as over the page
    if (part.width < box.width || part.height < box.height) {
      part.width = Math.max(part.width, box.width);
      part.height = Math.max(part.height, box.height);
    } else {
      cut.setTransform(1, 0, 0, 1, 0, 0);
      cut.clearRect(0, 0, box.width, box.height);
    }
    cut.setTransform(1, 0, 0, 1, -box.x, -box.y);
    const { a, b, c, d, e, f } = transform;
    cut.transform(a, b, c, d, e, f);
    cut.globalAlpha = ctx.globalAlpha;
    cut.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
    cut.drawImage(image, x, y, width, height);
    cut.setTransform(1, 0, 0, 1, 0, 0);
    cut.globalAlpha = 1;
    cut.globalCompositeOperation = "destination-in";
    const { x: left, y: top, width: wide, height: high } = box;
    cut.drawImage(canvas, left, top, wide, high, 0, 0, wide, high);
    cut.globalCompositeOperation = "source-over";
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = mixing;
    own.drawImage(part, 0, 0, wide, high, left, top, wide, high);
    ctx.restore();
  };

  ctx.fillRect = (x, y, width, height) => {
    if (!isPaperClear() || !isWhole(x, y, width, height)) {
      own.fillRect(x, y, width, height);
      return;
    }
    own.clearRect(x, y, width, height);
    begin();
    dye(String(ctx.fillStyle));
  };
  ctx.clearRect = (x, y, width, height) => {
    own.clearRect(x, y, width, height);
    if (isPaperClear() && isWhole(x, y, width, height)) {
      begin();
      dye("transparent");
    }
  };
  (ctx as any).drawImage = (...args: any[]) => {
    const element =
      isPaperClear() && args.length === 5 ? strokeOn(args[0]) : undefined;
    if (element) {
      mark(
        element,
        ...(args as [HTMLCanvasElement, number, number, number, number]),
      );
    } else {
      own.drawImage(...args);
    }
  };
  // the picker of colours asks for one pixel, and the paper has one too
  ctx.getImageData = (x: number, y: number, width: number, height: number) => {
    const image = own.getImageData(x, y, width, height);
    if (isPaperClear() && width === 1 && height === 1 && image.data[3] < 255) {
      cut.save();
      cut.setTransform(1, 0, 0, 1, 0, 0);
      cut.globalCompositeOperation = "copy";
      part.width ||= 1;
      part.height ||= 1;
      cut.fillStyle = "#fff";
      cut.fillRect(0, 0, 1, 1);
      cut.globalCompositeOperation = "source-over";
      cut.fillStyle = color || "#fff";
      cut.fillRect(0, 0, 1, 1);
      cut.drawImage(canvas, x, y, 1, 1, 0, 0, 1, 1);
      const seen = cut.getImageData(0, 0, 1, 1);
      cut.restore();
      return seen;
    }
    return image;
  };

  container.prepend(paper, marks);
  return () => {
    // what it has of its own hides what every context has
    for (const name of Object.keys(own)) {
      delete (ctx as any)[name];
    }
    paper.remove();
    marks.remove();
    marks.width = part.width = 0;
  };
};
