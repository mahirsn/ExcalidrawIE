import { cutDashes, fitDashes, joinDashes } from "./dashes";
import {
  hiddenPens,
  isHighlighter,
  isSamePen,
  movePen,
  PEN_TYPES,
  readOrder,
  scaleOf,
  stepOf,
  togglePen,
} from "./pens";
import { straighten } from "./straight";
import { isOnTape } from "./tape";

describe("straight lines", () => {
  it("are level or upright when they nearly are", () => {
    expect(straighten(200, 6)).toEqual([200, 0]);
    expect(straighten(-5, -200)).toEqual([0, -200]);
    expect(straighten(200, 40)).toEqual([200, 40]);
    expect(straighten(0, 0)).toEqual([0, 0]);
  });
});

describe("what is a highlighter's", () => {
  const stroke = (props: object) =>
    ({ type: "freedraw", opacity: 100, strokeWidth: 1, ...props } as any);

  it("is told by the pen that made it", () => {
    expect(
      isHighlighter(stroke({ customData: { mmsPen: "highlighter" } })),
    ).toBe(true);
    expect(
      isHighlighter(
        stroke({
          customData: { mmsPen: "brush" },
          opacity: 45,
          strokeWidth: 5,
        }),
      ),
    ).toBe(false);
  });

  it("or by its looks, in drawings from before", () => {
    expect(isHighlighter(stroke({ opacity: 45, strokeWidth: 8 }))).toBe(true);
    expect(isHighlighter(stroke({ opacity: 60, strokeWidth: 0.8 }))).toBe(
      false,
    );
    expect(
      isHighlighter(stroke({ type: "line", opacity: 45, strokeWidth: 8 })),
    ).toBe(false);
  });
});

describe("a tap on tape", () => {
  const tape = {
    x: 100,
    y: 100,
    width: 200,
    height: 0,
    angle: 0,
    points: [
      [0, 0],
      [200, 0],
    ],
  } as any;

  it("is on it up to its edge", () => {
    expect(isOnTape(tape, [200, 109], 10)).toBe(true);
    expect(isOnTape(tape, [200, 111], 10)).toBe(false);
    expect(isOnTape(tape, [315, 100], 10)).toBe(false);
  });

  it("is found when the tape was turned", () => {
    const upright = { ...tape, angle: Math.PI / 2 };
    expect(isOnTape(upright, [200, 190], 10)).toBe(true);
    expect(isOnTape(upright, [110, 100], 10)).toBe(false);
  });
});

describe("the size of a pen", () => {
  it("goes from a quarter to four times, and back to its step", () => {
    expect([-40, 0, 20, 40].map(scaleOf)).toEqual([0.25, 1, 2, 4]);
    for (let step = -20; step <= 20; step++) {
      expect(stepOf(scaleOf(step))).toBe(step);
    }
    expect(stepOf(undefined)).toBe(0);
  });

  it("tells favourites apart", () => {
    const pen = {
      type: "brush",
      color: "#000",
      width: "thin",
      opacity: 100,
      variability: "constant",
    } as const;
    expect(isSamePen(pen, { ...pen, scale: 1 })).toBe(true);
    expect(isSamePen(pen, { ...pen, scale: 2 })).toBe(false);
  });
});

describe("dashes", () => {
  it("are as long and as far apart as asked, around corners too", () => {
    const corner = [
      [0, 0, 0],
      [15, 0, 0.5],
      [15, 20, 1],
    ] as const;
    const pieces = cutDashes(corner, 10, 5);
    expect(pieces.map((piece) => piece.map(([x, y]) => [x, y]))).toEqual([
      [
        [0, 0],
        [10, 0],
      ],
      [
        [15, 0],
        [15, 10],
      ],
      [
        [15, 15],
        [15, 20],
      ],
    ]);
    expect(pieces[2][1][2]).toBe(1);
  });

  it("stand repeated points and dots", () => {
    const pieces = cutDashes(
      [
        [0, 0, 1],
        [0, 0, 1],
        [30, 0, 1],
      ],
      0.1,
      9.9,
    );
    expect(pieces).toHaveLength(3);
    expect(cutDashes([[1, 1, 1]], 5, 5)).toEqual([]);
    expect(cutDashes([], 5, 5)).toEqual([]);
  });
});

describe("dashes cut again", () => {
  const circle = Array.from({ length: 101 }, (_, i) => {
    const turn = (i / 100) * 2 * Math.PI;
    return [100 * Math.cos(turn), 100 * Math.sin(turn), 0.5] as const;
  });
  const placed = (cut: ReturnType<typeof cutDashes>) =>
    cut.map((ink, place) => ({ place, ink }));

  it("find the way of the pen again", () => {
    const strokes = joinDashes(placed(cutDashes(circle, 20, 15)));
    expect(strokes).toHaveLength(1);
    for (const [x, y] of strokes[0]) {
      expect(Math.abs(Math.hypot(x, y) - 100)).toBeLessThan(0.5);
    }
  });

  it("leave erased ones out", () => {
    const pieces = placed(cutDashes(circle, 20, 15));
    expect(joinDashes(pieces.filter((_, i) => i !== 5))).toHaveLength(2);
    // half of one is gone
    const half = pieces.map((piece, i) =>
      i === 5 ? { ...piece, ink: piece.ink.slice(0, 2) } : piece,
    );
    expect(joinDashes(half)).toHaveLength(2);
  });

  it("get no shorter, however often", () => {
    let ink: ReturnType<typeof cutDashes>[number] = [
      [0, 0, 1],
      [300, 0, 1],
    ];
    for (let i = 0; i < 20; i++) {
      const cut = fitDashes(ink, i % 2 ? 9 : 31, i % 2 ? 9 : 31);
      [ink] = joinDashes(placed(cut));
      expect(ink[0][0]).toBeCloseTo(0);
      expect(ink.at(-1)![0]).toBeCloseTo(300);
    }
    expect(
      fitDashes(
        [
          [0, 0, 1],
          [5, 0, 1],
        ],
        9,
        9,
      ),
    ).toHaveLength(1);
  });
});

describe("the pens in the bar", () => {
  it("are read as they were stored, and never none", () => {
    expect(readOrder(undefined)).toEqual([...PEN_TYPES]);
    expect(readOrder([])).toEqual([...PEN_TYPES]);
    expect(readOrder(["quill"])).toEqual([...PEN_TYPES]);
    expect(readOrder(["brush", "quill", "pencil", "brush"])).toEqual([
      "brush",
      "pencil",
    ]);
  });

  it("are moved, put away and put back", () => {
    const order = readOrder(["brush", "pencil", "tape"]);
    expect(movePen(order, "pencil", -1)).toEqual(["pencil", "brush", "tape"]);
    expect(movePen(order, "brush", -1)).toEqual(order);
    expect(togglePen(order, "pencil")).toEqual(["brush", "tape"]);
    expect(togglePen(["brush", "tape"], "pencil")).toEqual([
      "brush",
      "tape",
      "pencil",
    ]);
    expect(togglePen(["brush"], "brush")).toEqual(["brush"]);
    expect(hiddenPens(order)).toEqual(["ballpoint", "fountain", "highlighter"]);
  });
});
