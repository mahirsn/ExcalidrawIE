import { sideFor } from "./beside";

const TABLET = { width: 1200, height: 800 };

describe("where the panel stands", () => {
  it("is the middle while it covers nothing there", () => {
    expect(sideFor([100, 100, 300, 200], TABLET)).toBe("bottom");
  });

  it("is beside what lies in the middle", () => {
    expect(sideFor([450, 350, 750, 500], TABLET)).toBe("right");
    expect(sideFor([500, 350, 1100, 500], TABLET)).toBe("left");
  });

  it("covers as little as it can of a long line", () => {
    expect(sideFor([250, 378, 850, 382], TABLET)).toBe("right");
  });
});
