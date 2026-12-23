/** Finding words in the text of a page, however they are written. */
import { atom } from "../app-jotai";

export type TextItem = { str: string; hasEOL: boolean };

/** Text to compare, and which character of the original each came from. */
export type Folded = { text: string; from: number[] };

const MARKS = /\p{M}/gu;

/** Without case, accents, ligatures and extra blanks; ı is i, as İ is. */
export const foldText = (original: string): Folded => {
  let text = "";
  const from: number[] = [];
  let at = 0;
  for (const character of original) {
    const folded = /\s/.test(character)
      ? text === "" || text.endsWith(" ")
        ? ""
        : " "
      : character === "\u00ad"
      ? ""
      : character
          .normalize("NFKD")
          .toLowerCase()
          .replace(MARKS, "")
          .replace(/ı/g, "i");
    for (let i = 0; i < folded.length; i++) {
      from.push(at);
    }
    text += folded;
    at += character.length;
  }
  return { text, from };
};

export const foldQuery = (query: string) => foldText(query).text.trimEnd();

/** The text of a page in one piece: where lines end, words do. */
export const joinItems = (items: readonly TextItem[]) =>
  items.map(({ str, hasEOL }) => (hasEOL ? `${str}\n` : str)).join("");

export const findAll = (text: string, query: string) => {
  const found: number[] = [];
  if (query) {
    let at = text.indexOf(query);
    while (at >= 0) {
      found.push(at);
      at = text.indexOf(query, at + query.length);
    }
  }
  return found;
};

export type ItemPart = { item: number; from: number; to: number };

/** The parts of the items that each hit covers. */
export const locate = (items: readonly TextItem[], query: string) => {
  const folded = foldText(joinItems(items));
  return findAll(folded.text, query).map((at) => {
    const start = folded.from[at];
    const end = folded.from[at + query.length - 1] + 1;
    const parts: ItemPart[] = [];
    let begin = 0;
    items.forEach(({ str, hasEOL }, item) => {
      const from = Math.max(0, start - begin);
      const to = Math.min(str.length, end - begin);
      if (from < to) {
        parts.push({ item, from, to });
      }
      begin += str.length + (hasEOL ? 1 : 0);
    });
    return parts;
  });
};

/** One hit: the how manieth on which page. */
export type Hit = { page: string; nth: number };

export type PdfSearchState = {
  open: boolean;
  /** folded */
  query: string;
  current: Hit | null;
};

export const NO_SEARCH: PdfSearchState = {
  open: false,
  query: "",
  current: null,
};

export const pdfSearchAtom = atom<PdfSearchState>(NO_SEARCH);
