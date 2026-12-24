/**
 * What is drawn on a page, taken apart for a PDF: ink as shapes, which stay
 * sharp however close one looks, and all else as pictures, in their order.
 */
import { exportScene, getCommonBounds } from "@excalidraw/excalidraw";

import type { NonDeletedExcalidrawElement } from "@excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";

import { isHighlighter } from "../pens/pens";

import type { Page } from "./layout";
import type { Layer, Matrix } from "./pdfCompose";

/** Pixels per scene unit, of what can't be a shape: 288 dots per inch. */
const SCALE = 3;
/** Strokes are wider than their bounds. */
const MARGIN = 32;

type Elements = readonly NonDeletedExcalidrawElement[];

export const elementsOn = (page: Page, elements: Elements) =>
  elements.filter((element) => {
    const [x1, y1, x2, y2] = getCommonBounds([element]);
    return (
      x1 - MARGIN < page.x + page.width &&
      x2 + MARGIN > page.x &&
      y1 - MARGIN < page.y + page.height &&
      y2 + MARGIN > page.y
    );
  });

/** Filled strokes and those cut off by a frame are left to pictures. */
const isInk = (element: NonDeletedExcalidrawElement) =>
  element.type === "freedraw" &&
  element.backgroundColor === "transparent" &&
  !element.frameId;

/** Neighbours of the same kind, so that what lies on top stays on top. */
export const inRuns = <T>(items: readonly T[], kind: (item: T) => boolean) => {
  const runs: { is: boolean; items: T[] }[] = [];
  for (const item of items) {
    const is = kind(item);
    const last = runs[runs.length - 1];
    if (last?.is === is) {
      last.items.push(item);
    } else {
      runs.push({ is, items: [item] });
    }
  }
  return runs;
};

/** The transform Excalidraw gives a stroke: moved, then turned in place. */
export const readTransform = (transform: string): Matrix | null => {
  const numbers = transform.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)?.map(Number);
  if (
    !/^\s*translate\([^)]*\)\s*rotate\([^)]*\)\s*$/.test(transform) ||
    numbers?.length !== 5
  ) {
    return null;
  }
  const [x, y, degrees, cx, cy] = numbers;
  const cos = Math.cos((degrees * Math.PI) / 180);
  const sin = Math.sin((degrees * Math.PI) / 180);
  return [
    cos,
    sin,
    -sin,
    cos,
    x + cx - cos * cx + sin * cy,
    y + cy - sin * cx - cos * cy,
  ];
};

const round = (n: number) => Math.round(n * 1000) / 1000;

/**
 * The outline of a stroke with cubic curves, the only ones a PDF has: what
 * writes the PDF takes quadratic ones for others, and bends the ink.
 */
export const toCubic = (path: string) => {
  const parts: string[] = [];
  let x = 0;
  let y = 0;
  for (const [, command, rest] of path.matchAll(/([a-df-z])([^a-df-z]*)/gi)) {
    const n = (rest.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    const size = { M: 2, L: 2, Q: 4, Z: 0 }[command];
    if (
      size === undefined ||
      (size ? !n.length || n.length % size : n.length)
    ) {
      return null;
    }
    if (!size) {
      parts.push("Z");
    }
    for (let i = 0; i < n.length; i += size) {
      const [endX, endY] = n.slice(i + size - 2, i + size);
      if (command === "Q") {
        const curve = [
          x + (2 / 3) * (n[i] - x),
          y + (2 / 3) * (n[i + 1] - y),
          endX + (2 / 3) * (n[i] - endX),
          endY + (2 / 3) * (n[i + 1] - endY),
          endX,
          endY,
        ];
        parts.push(`C${curve.map(round).join(" ")}`);
      } else {
        parts.push(`${command}${round(endX)} ${round(endY)}`);
      }
      x = endX;
      y = endY;
    }
  }
  return parts.length ? parts.join("") : null;
};

const context = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d", { willReadFrequently: true })!;
};

/** Any colour CSS knows, and how opaque it is. */
export const readColor = (color: string) => {
  const ctx = context(1, 1);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const [red, green, blue, alpha] = ctx.getImageData(0, 0, 1, 1).data;
  return {
    color: [red / 255, green / 255, blue / 255] as const,
    alpha: alpha / 255,
  };
};

const deflate = async (bytes: Uint8Array) =>
  new Uint8Array(
    await new Response(
      new Blob([bytes as BlobPart])
        .stream()
        .pipeThrough(new CompressionStream("deflate")),
    ).arrayBuffer(),
  );

const exportConfig = (page: Page) => ({
  x: page.x,
  y: page.y,
  width: page.width,
  height: page.height,
  padding: 0,
  canvasBackgroundColor: false as const,
});

/** Null if Excalidraw draws strokes in a way not known here. */
const inkLayers = async (
  page: Page,
  elements: Elements,
): Promise<Layer[] | null> => {
  const layers: Layer[] = [];
  for (const element of elements) {
    const svg = await exportScene({
      type: "svg",
      data: { elements: [element], files: {} },
      config: { ...exportConfig(page), scale: 1, skipInliningFonts: true },
    });
    const paths = svg.querySelectorAll("g[transform] > path[d]");
    const matrix = readTransform(
      paths[0]?.parentElement?.getAttribute("transform") ?? "",
    );
    const path = toCubic(paths[0]?.getAttribute("d") ?? "");
    if (paths.length !== 1 || !matrix || !path) {
      return null;
    }
    const { color, alpha } = readColor(element.strokeColor);
    layers.push({
      kind: "ink",
      path,
      matrix,
      color,
      opacity: (alpha * element.opacity) / 100,
    });
  }
  return layers;
};

const pictureLayer = async (
  page: Page,
  elements: Elements,
  files: BinaryFiles,
): Promise<Layer | null> => {
  const [x1, y1, x2, y2] = getCommonBounds(elements);
  const x = Math.max(0, Math.floor(x1 - MARGIN - page.x));
  const y = Math.max(0, Math.floor(y1 - MARGIN - page.y));
  const width = Math.min(page.width, Math.ceil(x2 + MARGIN - page.x)) - x;
  const height = Math.min(page.height, Math.ceil(y2 + MARGIN - page.y)) - y;
  if (width <= 0 || height <= 0) {
    return null;
  }
  const canvas = await exportScene({
    type: "canvas",
    data: { elements, files },
    config: {
      ...exportConfig(page),
      x: page.x + x,
      y: page.y + y,
      width,
      height,
      scale: SCALE,
    },
  });
  const { width: columns, height: rows } = canvas;
  const image = canvas.getContext("2d")!.getImageData(0, 0, columns, rows);
  canvas.width = canvas.height = 0;
  const { data } = image;
  const alpha = new Uint8Array(columns * rows);
  let opaque = true;
  let empty = true;
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = data[i * 4 + 3];
    opaque &&= alpha[i] === 255;
    empty &&= alpha[i] === 0;
  }
  if (empty) {
    return null;
  }
  const place = { x, y, width, height, columns, rows };
  const mask = opaque ? null : await deflate(alpha);
  if (elements.some(({ type }) => type === "image")) {
    // photos would be huge otherwise
    for (let i = 3; i < data.length; i += 4) {
      data[i] = 255;
    }
    const ctx = context(columns, rows);
    ctx.putImageData(image, 0, 0);
    const jpeg = await new Promise<Blob>((resolve, reject) =>
      ctx.canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("toBlob"))),
        "image/jpeg",
        0.92,
      ),
    );
    ctx.canvas.width = ctx.canvas.height = 0;
    return {
      kind: "picture",
      ...place,
      data: new Uint8Array(await jpeg.arrayBuffer()),
      filter: "DCTDecode",
      alpha: mask,
    };
  }
  const colors = new Uint8Array(alpha.length * 3);
  for (let i = 0; i < alpha.length; i++) {
    colors[i * 3] = data[i * 4];
    colors[i * 3 + 1] = data[i * 4 + 1];
    colors[i * 3 + 2] = data[i * 4 + 2];
  }
  return {
    kind: "picture",
    ...place,
    data: await deflate(colors),
    filter: "FlateDecode",
    alpha: mask,
  };
};

export const layersOf = async (
  page: Page,
  elements: Elements,
  files: BinaryFiles,
) => {
  const layers: Layer[] = [];
  for (const { is: lets, items } of inRuns(
    elementsOn(page, elements),
    isHighlighter,
  )) {
    for (const run of inRuns(items, isInk)) {
      const ink = run.is ? await inkLayers(page, run.items) : null;
      const made = ink ?? [await pictureLayer(page, run.items, files)];
      layers.push(
        ...made.flatMap((layer) => (layer ? [{ ...layer, lets }] : [])),
      );
    }
  }
  return layers;
};
