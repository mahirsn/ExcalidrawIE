import { back, forward, keepOnPages, nextLine, pushInto } from "./focus";

const line = { left: 40, right: 640, gap: 32 };
const box = { x: 40, y: 100, width: 200, height: 60 };

describe("the part of the paper that the pad shows", () => {
  it("goes along the line, to its very end, and to the next", () => {
    const places = [box];
    for (let i = 0; i < 5; i++) {
      places.push(forward(places.at(-1)!, line));
    }
    expect(places.map(({ x, y }) => [x, y])).toEqual([
      [40, 100],
      [160, 100],
      [280, 100],
      [400, 100],
      [440, 100],
      [40, 132],
    ]);
  });

  it("goes back the same way", () => {
    expect(back({ ...box, x: 100 }, line).x).toBe(40);
    expect(back({ ...box, y: 132 }, line)).toEqual({ ...box, x: 440 });
    expect(nextLine({ ...box, x: 300 }, line)).toEqual({ ...box, y: 132 });
  });

  it("begins a line anew when the paper is narrower than itself", () => {
    const narrow = { ...line, right: 100 };
    expect(forward(box, narrow)).toEqual({ ...box, y: 132 });
    expect(back(box, narrow)).toEqual({ ...box, y: 68 });
  });

  it("goes from page to page, and never off the paper", () => {
    const pages = [
      { x: 0, y: 0, width: 700, height: 200 },
      { x: 20, y: 224, width: 700, height: 200 },
    ];
    const go = (from: typeof box, to: typeof box) =>
      keepOnPages(from, to, pages, 32);
    const low = { ...box, y: 160 };
    expect(go(box, nextLine(box, line)).y).toBe(132);
    const second = go(low, nextLine(low, line));
    expect([second.x, second.y]).toEqual([60, 256]);
    const above = { ...second, y: 190 };
    expect(go(second, above)).toEqual({ ...second, x: 40, y: 140 });
    const last = { ...second, y: 390 };
    expect(go(last, nextLine(last, line))).toBe(last);
    expect(go({ ...box, y: 0 }, { ...box, y: -40 })).toEqual({ ...box, y: 0 });
    // beside the pages it goes where it likes
    const beside = { ...box, x: 2000 };
    expect(go(beside, { ...beside, y: 900 }).y).toBe(900);
  });

  it("is brought into view, its beginning first", () => {
    expect(pushInto(10, 50, 0, 100)).toBe(0);
    expect(pushInto(-20, 20, 0, 100)).toBe(20);
    expect(pushInto(90, 130, 0, 100)).toBe(-30);
    expect(pushInto(50, 250, 0, 100)).toBe(-50);
  });
});
