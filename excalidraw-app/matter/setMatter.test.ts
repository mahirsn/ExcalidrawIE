import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readRules } from "../physics/rules";

import { setMatter } from "./setMatter";

const box = (customData: Record<string, unknown> = {}) =>
  ({
    ...{ id: "a", type: "rectangle", x: 0, y: 0, width: 100, height: 100 },
    ...{ backgroundColor: "transparent", version: 1, customData },
  } as unknown as ExcalidrawElement);

describe("another matter", () => {
  it("is what it would have been at once", () => {
    const glass = setMatter(box(), { of: "glass" }, true);
    expect(readRules(glass).behaves).toBe("stays");
    const water = setMatter(glass, { of: "water" }, true);
    expect(readRules(water)).toEqual(
      readRules(setMatter(box(), { of: "water" }, true)),
    );
    expect(readRules(water).behaves).toBe("fluid");
  });

  it("leaves how somebody said that a solid moves", () => {
    const iron = setMatter(
      box({ physics: { behaves: "stays" } }),
      { of: "iron" },
      true,
    );
    expect(readRules(iron).behaves).toBe("stays");
  });
});
