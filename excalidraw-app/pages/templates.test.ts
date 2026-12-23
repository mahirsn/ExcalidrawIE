import { TEMPLATES, templatePath } from "./templates";

describe("templates", () => {
  it.each(TEMPLATES)("%s stays on the page, whatever its size", (template) => {
    for (const [width, height] of [
      [794, 1123],
      [794, 561],
      [400, 300],
    ]) {
      const path = templatePath(template, width, height);
      const bars = [
        ...path.matchAll(/M([\d.-]+) ([\d.-]+)h([\d.-]+)v([\d.-]+)/g),
      ].map(([, ...numbers]) => numbers.map(Number));
      expect(bars.length).toBeGreaterThan(3);
      for (const [x, y, w, h] of bars) {
        expect(w).toBeGreaterThan(0);
        expect(h).toBeGreaterThan(0);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x + w).toBeLessThanOrEqual(width + 2);
        expect(y + h).toBeLessThanOrEqual(height + 2);
      }
    }
  });
});
