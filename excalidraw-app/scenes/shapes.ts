/**
 * Simple shapes that controls, graphs and arrows are drawn with: the same
 * ones become elements of the drawing at rest, and are painted while a scene
 * is in use. Places are those of the canvas, y down.
 */
export type XY = readonly [x: number, y: number];
export type Box = { x: number; y: number; width: number; height: number };

type Look = {
  stroke?: string;
  fill?: string;
  /** of the line; 0 draws none */
  thick?: number;
  opacity?: number;
};
export type Shape =
  | (Look & { kind: "box"; round?: boolean } & Box)
  | (Look & { kind: "circle"; x: number; y: number; r: number })
  | (Look & {
      kind: "line";
      points: readonly XY[];
      dashed?: boolean;
      arrow?: boolean;
    })
  | (Look & {
      kind: "text";
      /** the middle of its height, and its left, middle or right end */
      x: number;
      y: number;
      text: string;
      size: number;
      align: "left" | "center" | "right";
    });

export const INK = "#1e1e1e";
export const FAINT = "#adb5bd";
export const PAPER = "#ffffff";
export const ACCENT = "#4263eb";

/** How wide a text is in Excalifont, about: here nothing can measure it. */
export const widthOf = (text: string, size: number) =>
  [...text].reduce(
    (sum, letter) =>
      sum +
      (/[.,:;'|!iıl·]/.test(letter)
        ? 0.27
        : /[ ()\-1jr°²³]/.test(letter)
        ? 0.41
        : /[A-ZÇĞİÖŞÜmw@%]/.test(letter)
        ? 0.71
        : /\d/.test(letter)
        ? 0.63
        : 0.56),
    0,
  ) * size;

/** As much of it as fits. */
export const fitting = (text: string, size: number, width: number) => {
  if (widthOf(text, size) <= width) {
    return text;
  }
  let short = text;
  while (short.length > 1 && widthOf(`${short}…`, size) > width) {
    short = short.slice(0, -1);
  }
  return `${short.trimEnd()}…`;
};
