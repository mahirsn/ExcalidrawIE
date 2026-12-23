/** Which letters of a page are selected, and where: without the PDF itself. */

/** A letter of the page's text and its box, from the page's corner. */
export type Letter = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** the line it is in, counted in the order of the text */
  line: number;
};

export type Selection = { from: number; to: number };

const isBlank = (letter: Letter | undefined) => !letter || !letter.text.trim();

/** The letter at a spot, or the nearest one no farther than `reach`. */
export const letterAt = (
  letters: readonly Letter[],
  x: number,
  y: number,
  reach: number,
) => {
  let best = -1;
  let least = reach;
  letters.forEach((letter, i) => {
    const dx = Math.max(letter.x - x, x - letter.x - letter.width, 0);
    const dy = Math.max(letter.y - y, y - letter.y - letter.height, 0);
    // beside a line is nearer than above or below it
    const away = Math.hypot(dx, dy * 2);
    if (away < least || (away === 0 && best < 0)) {
      best = i;
      least = away;
    }
  });
  return best;
};

/** The word a letter is in; `to` is after its last letter. */
export const wordAt = (
  letters: readonly Letter[],
  index: number,
): Selection | null => {
  if (index < 0 || isBlank(letters[index])) {
    return null;
  }
  let [from, to] = [index, index + 1];
  const together = (a: number, b: number) =>
    !isBlank(letters[a]) &&
    !isBlank(letters[b]) &&
    letters[a].line === letters[b].line;
  while (together(from - 1, from)) {
    from--;
  }
  while (together(to - 1, to)) {
    to++;
  }
  return { from, to };
};

/** One end of the selection is dragged to a letter; it may pass the other. */
export const dragEnd = (
  { from, to }: Selection,
  end: "from" | "to",
  index: number,
): Selection => {
  const fixed = end === "from" ? to - 1 : from;
  return {
    from: Math.min(fixed, index),
    to: Math.max(fixed, index) + 1,
  };
};

export const textOf = (letters: readonly Letter[], { from, to }: Selection) =>
  letters
    .slice(from, to)
    .map(({ text, line }, i, all) =>
      i + 1 < all.length && all[i + 1].line !== line
        ? // a word that goes on in the next line
          text === "\u00ad"
          ? ""
          : `${text}\n`
        : text,
    )
    .join("");

/** One box for each line of the selection. */
export const linesOf = (
  letters: readonly Letter[],
  { from, to }: Selection,
) => {
  const boxes = new Map<number, [number, number, number, number]>();
  for (const { x, y, width, height, line } of letters.slice(from, to)) {
    const box = boxes.get(line);
    boxes.set(
      line,
      box
        ? [
            Math.min(box[0], x),
            Math.min(box[1], y),
            Math.max(box[2], x + width),
            Math.max(box[3], y + height),
          ]
        : [x, y, x + width, y + height],
    );
  }
  return [...boxes.values()].map(([x1, y1, x2, y2]) => ({
    x: x1,
    y: y1,
    width: x2 - x1,
    height: y2 - y1,
  }));
};
