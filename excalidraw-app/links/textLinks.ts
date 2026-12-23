/** Addresses in what was typed: of the web, of mail, and to call. */
import { safeUrl } from "./linkUrl";

/** Without a scheme only these endings make an address: notes.py is a file. */
const ENDINGS =
  "com|org|net|edu|gov|info|biz|io|dev|app|ai|me|co|tv|tr|de|uk|fr|nl|eu|az";

const PATTERNS: [RegExp, (text: string) => string][] = [
  [/https?:\/\/[^\s<>"]+/gi, (text) => text],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, (text) => `mailto:${text}`],
  [
    new RegExp(
      `(?:www\\.[^\\s<>"]+|(?:[a-z0-9-]+\\.)+(?:${ENDINGS})(?![\\w.-]*\\w)(?:[/?#][^\\s<>"]*)?)`,
      "gi",
    ),
    (text) => `https://${text}`,
  ],
  [
    /(?<![\w.,/-])(?:\+|0)\d(?:[ ()-]{0,2}\d){8,13}(?![\w/-])/g,
    (text) => `tel:${text.replace(/[^\d+]/g, "")}`,
  ],
];

/** What ends a sentence isn't the address's, nor a bracket never opened. */
const trim = (text: string) => {
  let end = text;
  for (;;) {
    const last = end.at(-1);
    if (
      last &&
      (".,;:!?'’”…".includes(last) ||
        (last === ")" && !end.includes("(")) ||
        (last === "]" && !end.includes("[")))
    ) {
      end = end.slice(0, -1);
    } else {
      return end;
    }
  }
};

export type TextLink = { from: number; to: number; url: string };

export const findLinks = (text: string) => {
  const found: TextLink[] = [];
  for (const [pattern, toUrl] of PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const address = trim(match[0]);
      const from = match.index;
      const to = from + address.length;
      const url = safeUrl(toUrl(address));
      if (url && !found.some((link) => from < link.to && to > link.from)) {
        found.push({ from, to, url });
      }
    }
  }
  return found.sort((a, b) => a.from - b.from);
};

/**
 * Where a letter of the wrapped text is in the text as it was typed: they
 * differ only in white space.
 */
export const unwrap = (wrapped: string, at: number, typed: string) => {
  let letters = wrapped.slice(0, at).replace(/\s/g, "").length;
  for (let i = 0; i < typed.length; i++) {
    if (!/\s/.test(typed[i]) && letters-- === 0) {
      return i;
    }
  }
  return -1;
};
