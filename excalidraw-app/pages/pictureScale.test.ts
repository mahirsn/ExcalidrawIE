import { pictureSize } from "./pictureScale";

const page = { width: 800, height: 1100 };

describe("pages in one picture", () => {
  it("lie under each other, as wide as the widest", () => {
    expect(pictureSize([page])).toEqual({ width: 800, height: 1100, scale: 2 });
    expect(pictureSize([page, { width: 1100, height: 800 }])).toEqual({
      width: 1100,
      height: 1916,
      scale: 2,
    });
  });

  it("are never larger than a canvas may be", () => {
    for (const count of [10, 50, 300]) {
      const { width, height, scale } = pictureSize(Array(count).fill(page));
      expect(height * scale <= 16_000).toBe(true);
      expect(width * height * scale * scale <= 40_000_001).toBe(true);
    }
  });
});
