/** The text of the pages of a PDF, and where it stands on them. */
import { getPdf } from "./pdfFiles";
import { foldText, joinItems, locate } from "./search";

import type { Rect } from "./layout";
import type { PdfBackground } from "./pdfFiles";
import type { Letter } from "./textSelection";
import type { PageViewport, PDFPageProxy } from "pdfjs-dist";
import type { TextItem as PdfItem } from "pdfjs-dist/types/src/display/api";

/** Folded text by page: small enough to keep for the longest book. */
const texts = new Map<string, string>();

const itemsOf = async (asset: string, number: number) => {
  const page = await (await getPdf(asset)).getPage(number);
  const { items } = await page.getTextContent();
  return {
    page,
    items: items.filter((item): item is PdfItem => "str" in item),
  };
};

export const pdfTextOf = async ({ asset, number }: PdfBackground) => {
  const key = `${asset}/${number}`;
  let text = texts.get(key);
  if (text === undefined) {
    ({ text } = foldText(joinItems((await itemsOf(asset, number)).items)));
    texts.set(key, text);
  }
  return text;
};

let pen: CanvasRenderingContext2D | null = null;

/** How much of a text's width its first letters take, about. */
const shareOf = (text: string, length: number) => {
  if (length <= 0 || length >= text.length) {
    return length <= 0 ? 0 : 1;
  }
  pen ??= document.createElement("canvas").getContext("2d")!;
  pen.font = "16px sans-serif";
  const all = pen.measureText(text).width;
  return all
    ? pen.measureText(text.slice(0, length)).width / all
    : length / text.length;
};

export const viewportOf = (
  page: PDFPageProxy,
  rotation: number,
  width: number,
) => {
  const turn = (page.rotate + rotation) % 360;
  const natural = page.getViewport({ scale: 1, rotation: turn });
  return page.getViewport({ scale: width / natural.width, rotation: turn });
};

/** The box of some letters of a text, from the page's corner. */
const boxOf = (
  { str, transform, width: length }: PdfItem,
  from: number,
  to: number,
  viewport: PageViewport,
): Rect => {
  const [a, b, c, d, x, y] = transform as number[];
  const along = Math.hypot(a, b) || 1;
  const size = Math.hypot(c, d);
  const [ux, uy] = [a / along, b / along];
  const [vx, vy] = size ? [c / size, d / size] : [0, 1];
  const corners = [
    [shareOf(str, from) * length, -0.22 * size],
    [shareOf(str, to) * length, 0.92 * size],
  ].flatMap(([s], _, all) =>
    all.map(([, t]) =>
      viewport.convertToViewportPoint(x + ux * s + vx * t, y + uy * s + vy * t),
    ),
  );
  const xs = corners.map(([left]) => left);
  const ys = corners.map(([, top]) => top);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return {
    x: left,
    y: top,
    width: Math.max(...xs) - left,
    height: Math.max(...ys) - top,
  };
};

/** Where the hits are, for a page so wide. */
export const pdfHits = async (
  { asset, number, rotation }: PdfBackground,
  width: number,
  query: string,
): Promise<Rect[][]> => {
  const { page, items } = await itemsOf(asset, number);
  const viewport = viewportOf(page, rotation, width);
  return locate(items, query).map((parts) =>
    parts.map(({ item, from, to }) => boxOf(items[item], from, to, viewport)),
  );
};

/** Every letter of a page, for a page so wide. */
export const pdfLetters = async (
  { asset, number, rotation }: PdfBackground,
  width: number,
): Promise<Letter[]> => {
  const { page, items } = await itemsOf(asset, number);
  const viewport = viewportOf(page, rotation, width);
  const letters: Letter[] = [];
  let line = 0;
  for (const item of items) {
    let at = 0;
    for (const text of item.str) {
      letters.push({
        text,
        line,
        ...boxOf(item, at, at + text.length, viewport),
      });
      at += text.length;
    }
    if (item.hasEOL) {
      line++;
    }
  }
  return letters;
};
