import { leftFor, sideFor } from "./beside";

const TABLET = { width: 1200, height: 800 };

describe("where the panel stands", () => {
  it("is the right while it covers nothing there", () => {
    expect(sideFor([100, 100, 300, 200], TABLET)).toBe("right");
  });

  it("is beside what lies in the middle", () => {
    expect(sideFor([450, 350, 750, 500], TABLET)).toBe("right");
    expect(sideFor([500, 350, 1100, 500], TABLET)).toBe("left");
  });

  it("is beside its button when that is on the left", () => {
    const at = (box: [number, number, number, number]) =>
      sideFor(box, TABLET, 64, 360, "left");
    expect(at([600, 200, 800, 400])).toBe("left");
    // it hides an end of it, which is seen well enough
    expect(at([350, 200, 900, 400])).toBe("left");
    // all of it would be hidden: below, which is free
    expect(at([100, 90, 300, 200])).toBe("bottom");
  });

  it("goes beside the thing that it would hide", () => {
    const at = (box: [number, number, number, number], width = 1200) =>
      leftFor(box, { width }, 64, 360);
    expect(at([600, 200, 800, 400])).toBe(80);
    expect(at([100, 90, 300, 200])).toBe(316);
    // no room for it there
    expect(at([100, 90, 300, 200], 600)).toBe(null);
  });

  it("covers as little as it can of a long line", () => {
    expect(sideFor([250, 378, 850, 382], TABLET)).toBe("right");
  });
});
