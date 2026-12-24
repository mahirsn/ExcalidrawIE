import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readAnimation, writeAnimation } from "./model";
import { createTimeline } from "./timeline";

const box = (
  id: string,
  [x, y]: readonly [number, number],
  animation?: unknown,
  more: object = {},
) =>
  ({
    ...{ id, type: "rectangle", x: x - 10, y: y - 10, width: 20, height: 20 },
    ...{ angle: 0, groupIds: [], isDeleted: false, customData: { animation } },
    ...more,
  } as unknown as ExcalidrawElement);
const line = (id: string, points: [number, number][]) =>
  box(id, [10, 10], undefined, { type: "line", points });
const at = (
  elements: ExcalidrawElement[],
  id: string,
  time: number,
): number[] =>
  createTimeline(elements)!
    .pose(id, time)!
    .middle.map((part) => Math.round(part * 1000) / 1000);

describe("what a document says", () => {
  it("takes only what is known", () => {
    expect(readAnimation({ customData: { animation: "x" } })).toEqual([]);
    expect(
      readAnimation({
        customData: {
          animation: [
            { at: 2, for: 1, opacity: 7, run: "alert(1)" },
            { at: -5, by: [1, "2"] },
            { at: 1, stroke: "url(x)" },
            { at: 0, by: [3, 4], ease: "wild", times: 2.4 },
          ],
        },
      }),
    ).toEqual([
      { at: 0, for: 0, ease: "smooth", times: 2, back: false, by: [3, 4] },
      { at: 2, for: 1, ease: "smooth", times: 1, back: false, opacity: 1 },
    ]);
  });
  it("is the same after it was stored", () => {
    const steps = readAnimation({
      customData: {
        animation: [
          { at: 1, for: 2, along: "l", heads: true, ease: "in", back: true },
          { at: 3, hold: "b", for: 0 },
        ],
      },
    });
    expect(
      readAnimation({ customData: { animation: writeAnimation(steps) } }),
    ).toEqual(steps);
    expect(writeAnimation([])).toBeUndefined();
  });
});

describe("a timeline", () => {
  it("is not there when nothing moves", () => {
    expect(createTimeline([box("a", [0, 0])])).toBe(null);
  });
  it("goes from where the step before has come, also when that isn't over", () => {
    const own = [
      box(
        "a",
        [0, 0],
        [
          { at: 0, for: 2, by: [100, 0], ease: "linear" },
          { at: 1, for: 1, by: [0, 40], ease: "linear" },
          { at: 5, by: [1, 1] },
        ],
      ),
    ];
    expect(at(own, "a", 0.5)).toEqual([25, 0]);
    expect(at(own, "a", 1.5)).toEqual([50, 20]);
    expect(at(own, "a", 9)).toEqual([51, 41]);
  });
  it("repeats, goes back and forth, and tells how long it is", () => {
    const step = { at: 1, for: 1, by: [10, 0], ease: "linear" };
    const back = [box("a", [0, 0], [{ ...step, back: true, times: 2 }])];
    expect([1.5, 2, 2.5, 3.5, 9].map((time) => at(back, "a", time)[0])).toEqual(
      [5, 10, 5, 5, 0],
    );
    expect(createTimeline(back)!.end).toBe(5);
    const forever = createTimeline([box("a", [0, 0], [{ ...step, times: 0 }])]);
    expect(forever!.endless).toBe(true);
    expect(forever!.pose("a", 101.25)!.middle[0]).toBeCloseTo(2.5);
  });
  it("follows a line at one speed, and turns with it", () => {
    const own = [
      line("l", [
        [0, 0],
        [30, 0],
        [30, 10],
      ]),
      box(
        "a",
        [5, 5],
        [{ at: 0, for: 4, along: "l", heads: true, ease: "linear" }],
      ),
    ];
    expect(at(own, "a", 2)).toEqual([25, 5]);
    expect(at(own, "a", 4)).toEqual([35, 15]);
    expect(createTimeline(own)!.pose("a", 4)!.angle).toBeCloseTo(90);
  });
  it("carries what holds on, lets go of it, and brings it to its place", () => {
    const own = [
      box(
        "ship",
        [0, 0],
        [
          { at: 1, for: 2, by: [100, 0], turn: 90, ease: "linear" },
          { at: 4, for: 1, by: [0, 500] },
        ],
      ),
      box(
        "load",
        [10, 0],
        [
          { at: 0, for: 3, hold: "ship" },
          { at: 5, for: 1, to: "port" },
        ],
      ),
      box("port", [300, 40]),
    ];
    // fixed to it: a quarter turn puts what was on the right below
    expect(at(own, "load", 3)).toEqual([100, 10]);
    expect(at(own, "load", 5)).toEqual([100, 10]);
    expect(at(own, "load", 6)).toEqual([300, 40]);
  });
  it("goes to where something that moves will be", () => {
    const own = [
      box("a", [0, 0], [{ at: 0, for: 2, to: "b" }]),
      box("b", [50, 0], [{ at: 1, for: 1, by: [0, 70] }]),
    ];
    expect(at(own, "a", 2)).toEqual([50, 70]);
  });
  it("tells what can't be, and does the rest", () => {
    const timeline = createTimeline([
      box("a", [0, 0], [{ hold: "b" }, { at: 1, by: [5, 0] }]),
      box("b", [0, 0], [{ hold: "a" }, { to: "gone" }, { along: "a" }]),
    ])!;
    expect(timeline.problems.map(({ id, what }) => `${id} ${what}`)).toEqual([
      "b cycle",
      "b missing",
      "b noLine",
    ]);
    expect(timeline.pose("a", 2)!.middle[0]).toBeCloseTo(5);
  });
  it("moves a group as one, and fades and colors it", () => {
    const timeline = createTimeline([
      box(
        "a",
        [0, 0],
        [
          { at: 0, opacity: 0 },
          { at: 1, for: 1, opacity: 1, scale: 2, ease: "linear" },
          { at: 2, for: 2, fill: "#ff0000", ease: "linear" },
        ],
        { groupIds: ["g"] },
      ),
      box("b", [100, 0], undefined, { groupIds: ["g"] }),
      box("c", [0, 0]),
    ])!;
    expect(timeline.moving).toEqual([
      { id: "a", ids: ["a", "b"], looks: [{}, { fill: "#ff0000" }] },
    ]);
    expect(timeline.pose("c", 0)).toBe(null);
    const half = timeline.pose("b", 1.5)!;
    expect([half.opacity, half.scale]).toEqual([0.5, 1.5]);
    // it grows about the middle of both
    expect(half.middle[0]).toBeCloseTo(50);
    expect(timeline.pose("b", 3)!.look).toEqual({ from: 0, to: 1, share: 0.5 });
  });
  it("is the same at a moment, whatever was asked before", () => {
    const own = createTimeline([
      box("a", [0, 0], [{ at: 0, for: 3, by: [9, 9], turn: 40, times: 0 }]),
    ])!;
    const first = own.pose("a", 7.3);
    own.pose("a", 100);
    own.pose("a", 0);
    expect(own.pose("a", 7.3)).toEqual(first);
  });
});
