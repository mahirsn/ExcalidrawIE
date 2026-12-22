import { recognizeStroke } from "./recognize";

import type { Point, Shape } from "./recognize";

/** a hand: small wobble, uneven speed, always the same for a seed */
const draw = (corners: readonly Point[], seed = 1, wobble = 1.6) => {
  let state = seed * 7919;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647 - 0.5;
  };
  const phase = random() * 6;
  const points: Point[] = [];
  for (let i = 1; i < corners.length; i++) {
    const [a, b] = [corners[i - 1], corners[i]];
    const steps = Math.max(2, Math.hypot(b[0] - a[0], b[1] - a[1]) / 5);
    for (let t = 0; t < 1; t += (1 + random()) / steps) {
      points.push([
        a[0] + (b[0] - a[0]) * t + Math.sin(points.length / 5 + phase) * wobble,
        a[1] + (b[1] - a[1]) * t + Math.cos(points.length / 6 + phase) * wobble,
      ]);
    }
  }
  points.push(corners[corners.length - 1]);
  return points;
};

const oval = (rx: number, ry: number, angle = 0, turns = 1): Point[] =>
  Array.from({ length: 73 }, (_, i) => {
    const t = (i / 72) * Math.PI * 2 * turns - 1;
    const [x, y] = [Math.cos(t) * rx, Math.sin(t) * ry];
    return [
      200 + x * Math.cos(angle) - y * Math.sin(angle),
      200 + x * Math.sin(angle) + y * Math.cos(angle),
    ];
  });

const turn = (points: readonly Point[], angle: number): Point[] =>
  points.map(([x, y]) => [
    x * Math.cos(angle) - y * Math.sin(angle),
    x * Math.sin(angle) + y * Math.cos(angle),
  ]);

const seeds = [1, 2, 3, 4, 5, 6];
const each = (
  corners: readonly Point[],
  check: (shape: Shape | null) => void,
) => seeds.forEach((seed) => check(recognizeStroke(draw(corners, seed))));

describe("recognizeStroke", () => {
  it("lines, level when nearly so", () => {
    each(
      [
        [0, 0],
        [200, 90],
      ],
      (shape) => expect(shape?.type).toBe("line"),
    );
    each(
      [
        [0, 0],
        [200, 6],
      ],
      (shape) => {
        expect(shape?.type).toBe("line");
        const [a, b] = (shape as any).points;
        expect(a[1]).toBeCloseTo(b[1], 5);
      },
    );
  });

  it("arrows", () => {
    each(
      [
        [0, 0],
        [200, 60],
        [170, 30],
        [200, 60],
        [160, 70],
      ],
      (shape) => expect(shape?.type).toBe("arrow"),
    );
  });

  it("rectangles, squares, and turned ones", () => {
    const box: Point[] = [
      [0, 0],
      [180, 0],
      [180, 100],
      [0, 100],
      [3, 4],
    ];
    each(box, (shape) => {
      expect(shape).toMatchObject({ type: "rectangle", angle: 0 });
      expect(Math.abs((shape as any).width - 180)).toBeLessThan(8);
    });
    each(
      [
        [0, 0],
        [122, 0],
        [120, 116],
        [0, 118],
        [0, -8],
      ],
      (shape) => {
        expect(shape?.type).toBe("rectangle");
        expect((shape as any).width).toBe((shape as any).height);
      },
    );
    each(turn(box, 0.5), (shape) => {
      expect(shape?.type).toBe("rectangle");
      expect(Math.abs((shape as any).angle - 0.5)).toBeLessThan(0.07);
    });
  });

  it("triangles and other polygons", () => {
    each(
      [
        [100, 0],
        [200, 160],
        [0, 165],
        [98, 6],
      ],
      (shape) => {
        expect(shape?.type).toBe("polygon");
        expect((shape as any).points).toHaveLength(3);
      },
    );
    const pentagon = Array.from(
      { length: 6 },
      (_, i): Point => [
        Math.sin((i * Math.PI * 2) / 5) * 100,
        -Math.cos((i * Math.PI * 2) / 5) * 100,
      ],
    );
    each(pentagon, (shape) => {
      expect(shape?.type).toBe("polygon");
      expect((shape as any).points).toHaveLength(5);
    });
  });

  it("circles and ellipses", () => {
    each(oval(80, 74), (shape) => {
      expect(shape?.type).toBe("ellipse");
      expect((shape as any).width).toBe((shape as any).height);
    });
    each(oval(120, 60, 0, 1.08), (shape) => {
      expect(shape?.type).toBe("ellipse");
      expect(Math.abs((shape as any).width - 240)).toBeLessThan(14);
    });
    each(oval(120, 60, 0.6), (shape) => {
      expect(shape?.type).toBe("ellipse");
      expect(Math.abs((shape as any).angle - 0.6)).toBeLessThan(0.1);
    });
  });

  it("leaves everything else", () => {
    const strokes: Point[][] = [
      [
        [0, 0],
        [60, 80],
        [120, 0],
        [180, 80],
        [240, 0],
      ], // a zigzag
      [
        [0, 0],
        [0, 150],
        [120, 150],
      ], // an L
      oval(80, 80, 0, 0.6), // an arc
      [
        [0, 0],
        [40, 90],
        [60, 10],
        [90, 80],
        [20, 40],
        [110, 20],
        [5, 5],
      ],
    ];
    strokes.forEach((stroke) =>
      each(stroke, (shape) => expect(shape).toBeNull()),
    );
    expect(recognizeStroke([[0, 0]])).toBeNull();
    expect(
      recognizeStroke([
        [1, 1],
        [1, 1],
        [1, 1],
      ]),
    ).toBeNull();
  });
});
