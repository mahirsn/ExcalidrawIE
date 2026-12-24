import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { atTheEnd, differenceOf } from "./record";
import { createTimeline } from "./timeline";

const box = (id: string, more: object = {}) =>
  ({
    ...{ id, type: "rectangle", x: 0, y: 0, width: 40, height: 20, angle: 0 },
    ...{ opacity: 100, strokeColor: "#1e1e1e", backgroundColor: "transparent" },
    ...{ groupIds: [], isDeleted: false, customData: {}, ...more },
  } as unknown as ExcalidrawElement);

describe("a step shown by hand", () => {
  it("is what was changed, and nothing else", () => {
    expect(differenceOf([box("a")], [box("a")])).toBe(null);
    expect(
      differenceOf(
        [box("a")],
        [
          box("a", {
            ...{ x: 80, y: 30, width: 80, height: 40, angle: Math.PI / 2 },
            ...{ opacity: 50, backgroundColor: "#ffc9c9" },
          }),
        ],
      ),
    ).toEqual({
      ...{ by: [100, 40], turn: 90, scale: 2, opacity: 0.5, fill: "#ffc9c9" },
    });
  });
  it("turns the shorter way", () => {
    const turn = (from: number, to: number) =>
      differenceOf([box("a", { angle: from })], [box("a", { angle: to })])!
        .turn;
    expect(turn(0.1, 2 * Math.PI - 0.1)).toBeCloseTo(-11.46);
    expect(turn(2 * Math.PI - 0.1, 0.1)).toBeCloseTo(11.46);
  });
  it("goes on from where the step before has come", () => {
    const own = box("a", {
      customData: { animation: [{ for: 1, by: [50, 0], turn: 30 }] },
    });
    const [there] = atTheEnd([own], [own]);
    expect([there.x, Math.round((there.angle * 180) / Math.PI)]).toEqual([
      50, 30,
    ]);
    const step = differenceOf([there], [box("a", { ...there, y: 70 })])!;
    expect(step).toEqual({ by: [0, 70] });
    const both = box("a", {
      customData: {
        animation: [...own.customData!.animation, { ...step, at: 1, for: 1 }],
      },
    });
    expect(createTimeline([both])!.pose("a", 2)!.middle).toEqual([70, 80]);
  });
});
