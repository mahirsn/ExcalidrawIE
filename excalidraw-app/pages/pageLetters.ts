/** The letters of the PDF pages that were touched last. */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { storedPages } from "./layout";
import { pdfLetters } from "./pdfText";

import type { Page } from "./layout";
import type { PdfBackground } from "./pdfFiles";
import type { Letter } from "./textSelection";

const AT_ONCE = 4;

const cache = new Map<string, Promise<Letter[]>>();
const ready = new WeakMap<Promise<Letter[]>, Letter[]>();

export const lettersOf = (page: Page) => {
  const key = JSON.stringify([page.background, page.width]);
  let letters = cache.get(key);
  if (!letters) {
    letters = pdfLetters(page.background as PdfBackground, page.width);
    letters.then(
      (value) => ready.set(letters!, value),
      () => cache.delete(key),
    );
    cache.set(key, letters);
    if (cache.size > AT_ONCE) {
      cache.delete(cache.keys().next().value!);
    }
  }
  return letters;
};

/** If they have been read already. */
export const readyLettersOf = (page: Page) => ready.get(lettersOf(page));

/** The line of text at a spot of the canvas, or null. */
export const textLineAt = async (
  elements: readonly ExcalidrawElement[],
  x: number,
  y: number,
) => {
  const page = storedPages(elements).find(
    (page) =>
      page.background.kind === "pdf" &&
      x >= page.x &&
      x <= page.x + page.width &&
      y >= page.y &&
      y <= page.y + page.height,
  );
  if (!page) {
    return null;
  }
  const letters = await lettersOf(page).catch(() => []);
  const [px, py] = [x - page.x, y - page.y];
  // one begins to mark a little before the first letter
  const letter = letters.find(
    (letter) =>
      letter.text.trim() &&
      py >= letter.y &&
      py <= letter.y + letter.height &&
      px >= letter.x - letter.height * 1.5 &&
      px <= letter.x + letter.width + letter.height * 1.5,
  );
  return letter
    ? { height: letter.height, middle: page.y + letter.y + letter.height / 2 }
    : null;
};
