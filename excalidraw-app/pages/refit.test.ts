import { refit } from "./refit";

describe("turning the tablet", () => {
  const page = 794;

  it("fits a page that filled the width again", () => {
    // upright, 737 are free; on its side, 1188
    const upright = 737 / page;
    expect(refit(upright, page, 737, 1188)).toBe(1);
    expect(refit(1188 / page, page, 1188, 737)).toBeCloseTo(upright);
  });

  it("makes one fit that no longer does, and leaves others", () => {
    expect(refit(1, page, 1188, 737)).toBeCloseTo(737 / page);
    expect(refit(0.5, page, 1188, 737)).toBe(0.5);
    expect(refit(0.5, page, 737, 1188)).toBe(0.5);
  });

  it("leaves a part that somebody looks at", () => {
    expect(refit(3, page, 1188, 737)).toBe(3);
    expect(refit(1, page, 1188, 1188)).toBe(1);
  });
});
