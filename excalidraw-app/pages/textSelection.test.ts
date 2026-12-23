import { dragEnd, letterAt, linesOf, textOf, wordAt } from "./textSelection";

/** letters ten wide and twenty high, thirty from line to line */
const lettersOf = (...lines: string[]) =>
  lines.flatMap((text, line) =>
    [...text].map((text, i) => ({
      text,
      x: i * 10,
      y: line * 30,
      width: 10,
      height: 20,
      line,
    })),
  );

const letters = lettersOf("basit sarkaç", "periyodu kısa");

describe("selecting text of a PDF", () => {
  it("finds the letter under a finger, or near it", () => {
    expect(letterAt(letters, 65, 10, 5)).toBe(6);
    expect(letterAt(letters, 123, 10, 5)).toBe(11);
    expect(letterAt(letters, 300, 10, 5)).toBe(-1);
    expect(letterAt([], 0, 0, 5)).toBe(-1);
  });

  it("selects the word there, but not over a line's end", () => {
    const word = wordAt(letters, 8)!;
    expect(textOf(letters, word)).toBe("sarkaç");
    expect(wordAt(letters, 5)).toBeNull();
    expect(textOf(letters, wordAt(letters, 12)!)).toBe("periyodu");
    expect(wordAt(letters, -1)).toBeNull();
  });

  it("goes on as an end is dragged, past the other one too", () => {
    const word = wordAt(letters, 8)!;
    const more = dragEnd(word, "to", 19);
    expect(textOf(letters, more)).toBe("sarkaç\nperiyodu");
    expect(textOf(letters, dragEnd(word, "to", 0))).toBe("basit s");
    expect(textOf(letters, dragEnd(word, "from", 0))).toBe("basit sarkaç");
  });

  it("has a box for every line", () => {
    expect(linesOf(letters, { from: 6, to: 20 })).toEqual([
      { x: 60, y: 0, width: 60, height: 20 },
      { x: 0, y: 30, width: 80, height: 20 },
    ]);
  });
});
