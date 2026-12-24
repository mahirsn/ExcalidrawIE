/**
 * Puts a PDF together from pages of others and what was drawn on them. A page
 * of a PDF stays what it was, with its text, its links and its sharpness; ink
 * lies on it as shapes, and all else as pictures.
 */
import {
  BlendMode,
  concatTransformationMatrix,
  degrees,
  drawObject,
  drawSvgPath,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setGraphicsState,
} from "./pdflib";

import type { PDFOperator, PDFRef } from "./pdflib";

/** Points (1/72 inch) per scene unit (1/96 inch). */
const POINTS = 0.75;

export type Matrix = readonly [
  a: number,
  b: number,
  c: number,
  d: number,
  e: number,
  f: number,
];
type Color = readonly [red: number, green: number, blue: number];

/** Places are seen from the page's corner at the top left, in scene units. */
export type Layer = {
  /** lets what is below it through, as the highlighter does */
  lets?: boolean;
} & (
  | {
      kind: "ink";
      /** the outline as an SVG path */
      path: string;
      /** from the path's own units to those of the page */
      matrix: Matrix;
      color: Color;
      opacity: number;
    }
  | {
      kind: "picture";
      x: number;
      y: number;
      width: number;
      height: number;
      columns: number;
      rows: number;
      data: Uint8Array;
      filter: "FlateDecode" | "DCTDecode";
      /** how opaque each pixel is, deflated */
      alpha: Uint8Array | null;
    }
);

export type Base =
  | { kind: "pdf"; asset: string; number: number; rotation: number }
  | {
      kind: "paper";
      width: number;
      height: number;
      lines: { path: string; color: Color } | null;
    };

export type Sheet = {
  /** how wide the page is in the drawing */
  width: number;
  /** what the paper is dyed with */
  tint: Color | null;
  layers: readonly Layer[];
};

type Box = { x: number; y: number; width: number; height: number };

/**
 * From the page as it is seen, from the top left corner down, to where a PDF
 * draws: from the bottom left corner up, before the page is turned.
 */
export const pageMatrix = (box: Box, turn: number, wide: number): Matrix => {
  const { x, y, width, height } = box;
  const s = (turn % 180 ? height : width) / wide;
  switch (turn) {
    case 90:
      return [0, s, s, 0, x, y];
    case 180:
      return [-s, 0, 0, s, x + width, y];
    case 270:
      return [0, -s, -s, 0, x + width, y + height];
    default:
      return [s, 0, 0, -s, x, y + height];
  }
};

const overlap = (a: Box, b: Box): Box => {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const width = Math.min(a.x + a.width, b.x + b.width) - x;
  const height = Math.min(a.y + a.height, b.y + b.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : a;
};

/** Pages are given one by one, in the order of `bases`. */
export const composePdf = async (
  bases: readonly Base[],
  open: (asset: string) => Promise<Uint8Array>,
) => {
  const pdf = await PDFDocument.create();
  const assets = new Map<string, number[]>();
  bases.forEach((base, i) => {
    if (base.kind === "pdf") {
      assets.set(base.asset, [...(assets.get(base.asset) ?? []), i]);
    }
  });
  const copies = new Map<
    number,
    Awaited<ReturnType<typeof pdf.copyPages>>[0]
  >();
  for (const [asset, places] of assets) {
    const source = await PDFDocument.load(await open(asset), {
      updateMetadata: false,
    });
    // what pages share is copied once if they are copied together, but one
    // page can't be in a PDF twice
    let left = places;
    while (left.length) {
      const now = new Map<number, number>();
      const later: number[] = [];
      for (const place of left) {
        const { number } = bases[place] as Extract<Base, { kind: "pdf" }>;
        if (now.has(number)) {
          later.push(place);
        } else {
          now.set(number, place);
        }
      }
      const pages = await pdf.copyPages(
        source,
        [...now.keys()].map((number) => number - 1),
      );
      [...now.values()].forEach((place, i) => copies.set(place, pages[i]));
      left = later;
    }
  }

  let count = 0;
  return {
    add: ({ width, tint, layers }: Sheet) => {
      const base = bases[count];
      const copy = copies.get(count);
      count++;
      let box: Box;
      let turn = 0;
      let page;
      if (copy && base.kind === "pdf") {
        page = pdf.addPage(copy);
        turn = (((page.getRotation().angle + base.rotation) % 360) + 360) % 360;
        page.setRotation(degrees(turn));
        box = overlap(page.getCropBox(), page.getMediaBox());
      } else {
        const paper = base as Extract<Base, { kind: "paper" }>;
        const size = [paper.width * POINTS, paper.height * POINTS] as const;
        page = pdf.addPage([...size]);
        box = { x: 0, y: 0, width: size[0], height: size[1] };
        if (paper.lines) {
          const [red, green, blue] = paper.lines.color;
          page.drawSvgPath(paper.lines.path, {
            x: 0,
            y: size[1],
            scale: POINTS,
            color: rgb(red, green, blue),
          });
        }
      }
      if (!tint && !layers.length) {
        return;
      }
      // As in the app, ink covers the page, and a highlighter leaves the text
      // dark.
      const { context } = pdf;
      const matrix = pageMatrix(box, turn, width);
      const height =
        (width * (turn % 180 ? box.width : box.height)) /
        (turn % 180 ? box.height : box.width);
      const states: Record<string, PDFRef> = {};
      const pictures: Record<string, PDFRef> = {};
      const operators: PDFOperator[] = [];
      const stateOf = (opacity: number, lets: boolean) => {
        const state = `${lets ? "M" : "S"}${Math.round(opacity * 1000)}`;
        states[state] ??= context.register(
          context.obj({
            Type: "ExtGState",
            ca: opacity,
            BM: lets ? BlendMode.Multiply : BlendMode.Normal,
          }),
        );
        return state;
      };
      const draw = (
        path: string,
        [a, b, c, d, e, f]: Matrix,
        color: Color,
        opacity: number,
        lets: boolean,
      ) => {
        const state = stateOf(opacity, lets);
        operators.push(
          pushGraphicsState(),
          // it draws paths upside down, as PDFs count upwards
          concatTransformationMatrix(a, b, -c, -d, e, f),
          ...drawSvgPath(path, {
            x: 0,
            y: 0,
            scale: undefined,
            color: rgb(...color),
            borderColor: undefined,
            borderWidth: 0,
            graphicsState: state,
          }),
          popGraphicsState(),
        );
      };
      if (tint) {
        draw(`M0 0H${width}V${height}H0Z`, [1, 0, 0, 1, 0, 0], tint, 1, true);
      }
      for (const layer of layers) {
        if (layer.kind === "ink") {
          const { path, matrix, color, opacity, lets = false } = layer;
          draw(path, matrix, color, opacity, lets);
          continue;
        }
        const about = (space: string) => ({
          Type: "XObject",
          Subtype: "Image",
          Width: layer.columns,
          Height: layer.rows,
          ColorSpace: space,
          BitsPerComponent: 8,
        });
        const mask =
          layer.alpha &&
          context.register(
            context.stream(layer.alpha, {
              ...about("DeviceGray"),
              Filter: "FlateDecode",
            }),
          );
        const name = `P${Object.keys(pictures).length}`;
        pictures[name] = context.register(
          context.stream(layer.data, {
            ...about("DeviceRGB"),
            Filter: layer.filter,
            ...(mask && { SMask: mask }),
          }),
        );
        operators.push(
          pushGraphicsState(),
          setGraphicsState(stateOf(1, !!layer.lets)),
          concatTransformationMatrix(
            layer.width,
            0,
            0,
            -layer.height,
            layer.x,
            layer.y + layer.height,
          ),
          drawObject(name),
          popGraphicsState(),
        );
      }
      const group = context.register(
        context.formXObject(operators, {
          BBox: context.obj([0, 0, width, height]),
          Resources: context.obj({ ExtGState: states, XObject: pictures }),
        }),
      );
      page.pushOperators(
        pushGraphicsState(),
        concatTransformationMatrix(...matrix),
        drawObject(page.node.newXObject("Ink", group)),
        popGraphicsState(),
      );
    },
    save: () => pdf.save({ useObjectStreams: false }),
  };
};
