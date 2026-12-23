import { scrollPlace, scrollTo } from "./scroll";

const limits = {
  bounds: { x: 0, y: 100, width: 794, height: 10_000 },
  offsets: { top: 72, right: 8, bottom: 128, left: 8 },
};
const view = (scrollY: number, zoom = 1) => ({
  scrollY,
  zoom: { value: zoom },
  height: 1000,
});

describe("the scroll bar", () => {
  it("is as large as what is seen, and where it is", () => {
    // 800 of 10000 are seen: less than a tenth
    expect(scrollPlace(view(-28), limits, 600)).toEqual({ size: 60, start: 0 });
    expect(scrollPlace(view(-28 - 9200), limits, 600)).toEqual({
      size: 60,
      start: 540,
    });
    expect(scrollPlace(view(-28 - 4600), limits, 600)!.start).toBeCloseTo(270);
    expect(scrollPlace(view(-28), limits, 300)!.size).toBe(50);
    expect(scrollPlace(view(-28, 0.25), limits, 600)!.size).toBeCloseTo(192);
  });

  it("isn't there when everything fits", () => {
    const small = { ...limits, bounds: { ...limits.bounds, height: 810 } };
    expect(scrollPlace(view(0), small, 600)).toBeNull();
  });

  it("goes where it is dragged, and no farther than the pages", () => {
    for (const start of [0, 130, 540]) {
      const scrollY = scrollTo(view(0), limits, 600, start)!;
      expect(scrollPlace(view(scrollY), limits, 600)!.start).toBeCloseTo(start);
    }
    expect(scrollTo(view(0), limits, 600, 9999)).toBe(-28 - 9200);
    expect(scrollTo(view(0), limits, 600, -50)).toBe(-28);
  });
});
