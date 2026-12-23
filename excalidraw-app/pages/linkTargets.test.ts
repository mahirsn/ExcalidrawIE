import { linkAt } from "./linkTargets";

describe("the link a finger means", () => {
  const links = [
    { x: 10, y: 10, width: 100, height: 20 },
    { x: 10, y: 36, width: 100, height: 20 },
  ];

  it("is the one below it, or the nearest", () => {
    expect(linkAt(links, 50, 20, 8)).toBe(links[0]);
    expect(linkAt(links, 50, 34, 8)).toBe(links[1]);
    expect(linkAt(links, 114, 45, 8)).toBe(links[1]);
    expect(linkAt(links, 50, 80, 8)).toBe(null);
  });
});
