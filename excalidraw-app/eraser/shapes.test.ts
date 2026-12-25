import {
  newArrowElement,
  newElement,
  newLinearElement,
} from "@excalidraw/element";

import type {
  ExcalidrawArrowElement,
  ExcalidrawElement,
} from "@excalidraw/element/types";

import { massOf, findScene } from "../physics/scene";

import { eraseAlong } from "./erase";

import type { Spot } from "./split";

const STATE = { kind: "part", size: 20, highlighterOnly: false } as Parameters<
  typeof eraseAlong
>[4];
const box = (
  id: string,
  [x, y, width, height]: readonly number[],
  more: Record<string, unknown> = {},
) => {
  const made = newElement({
    ...{ type: "rectangle" as const, x, y, width, height },
    ...{ backgroundColor: "#a5d8ff", ...more },
  });
  return { ...made, id } as ExcalidrawElement;
};
const cut = (
  elements: readonly ExcalidrawElement[],
  from: Spot,
  to: Spot,
  radius = 10,
) => eraseAlong(elements, from, to, radius, STATE, () => {}) ?? elements;
const alive = (elements: readonly ExcalidrawElement[]) =>
  elements.filter(({ isDeleted }) => !isDeleted);

describe("shapes under the area eraser", () => {
  it("lets go of an arrow at both ends when one stroke cuts both", () => {
    const arrow = {
      ...newArrowElement({ type: "arrow", x: 100, y: 80, points: [] as any }),
      ...{ id: "arrow", width: 200, height: 0 },
      points: [
        [0, 0],
        [200, 0],
      ],
      startBinding: { elementId: "a", fixedPoint: [1, 0.8], mode: "orbit" },
      endBinding: { elementId: "b", fixedPoint: [0, 0.8], mode: "orbit" },
    } as unknown as ExcalidrawArrowElement;
    const bound = { boundElements: [{ id: "arrow", type: "arrow" }] };
    const control = box("control", [0, 400, 50, 50], {
      customData: { control: { bindings: [{ to: ["a", "b"] }] } },
    });
    const after = cut(
      [
        { ...box("a", [0, 0, 100, 100]), ...bound } as ExcalidrawElement,
        { ...box("b", [300, 0, 100, 100]), ...bound } as ExcalidrawElement,
        ...[arrow, control],
      ],
      [-50, 0],
      [450, 0],
    );
    const now = after.find(({ id }) => id === "arrow") as typeof arrow;
    expect([now.startBinding, now.endBinding]).toEqual([null, null]);
    const { to } = after.find(({ id }) => id === "control")!.customData!.control
      .bindings[0];
    const ids = alive(after).map(({ id }) => id);
    expect(to.every((id: string) => ids.includes(id))).toBe(true);
  });

  it("changes the names of things, not what they are made of", () => {
    const pool = box("pool", [0, 300, 100, 100], {
      customData: { matter: { of: "water" } },
    });
    const after = cut(
      [box("water", [0, 0, 100, 100]), pool, box("[", [200, 0, 100, 100])],
      [-50, 50],
      [350, 50],
    );
    expect(alive(after)).toHaveLength(5);
    expect(after.find(({ id }) => id === "pool")!.customData).toEqual({
      matter: { of: "water" },
    });
  });

  it("leaves pieces that fall, and weigh as much as it did", () => {
    const after = alive(
      cut(
        [
          box("one", [0, 0, 100, 100], {
            customData: { physics: { mass: 0.6 }, scenePart: "one" },
          }),
        ],
        [-50, 50],
        [150, 50],
      ),
    );
    expect(after).toHaveLength(2);
    for (const { id, customData } of after) {
      expect(customData!.scenePart).toBe(id);
    }
    const scene = findScene(
      after,
      Object.fromEntries(after.map(({ id }) => [id, true])),
      10,
    )!;
    expect(scene.bodies).toHaveLength(2);
    const all = scene.bodies.reduce((sum, body) => sum + massOf(body), 0);
    expect(all).toBeCloseTo(0.6, 9);
  });

  it("is as solid as what is left of it, holes and all", () => {
    // 0.1 m of 1 kg/m² for each m²: 1 kg by its drawing, less the hole
    const [piece] = alive(
      cut([box("one", [0, 0, 100, 100])], [50, 50], [50, 50], 20),
    );
    const { bodies } = findScene([piece], { [piece.id]: true }, 10)!;
    expect(bodies).toHaveLength(1);
    expect(massOf(bodies[0])).toBeGreaterThan(0.86);
    expect(massOf(bodies[0])).toBeLessThan(0.885);
    const inHole = bodies[0].parts!.some(({ middle, corners }) =>
      corners.every(([x, y], i) => {
        const [nx, ny] = corners[(i + 1) % corners.length];
        const [px, py] = [50 - middle[0] - x, 50 - middle[1] - y];
        return (nx - x) * py - (ny - y) * px >= 0;
      }),
    );
    expect(inHole).toBe(false);
  });

  it("doesn't join the ends of a line that only come close", () => {
    const line = {
      ...newLinearElement({ type: "line", x: 0, y: 0 }),
      ...{ id: "line", width: 100, height: 100 },
      points: [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 7],
      ],
    } as unknown as ExcalidrawElement;
    const after = alive(cut([line], [50, -30], [50, 10], 5));
    expect(after).toHaveLength(2);
    expect(
      after.some(
        ({ x, y, ...one }) =>
          "points" in one &&
          one.points.some(([px, py]) => Math.hypot(x + px, y + py) < 1e-9),
      ),
    ).toBe(true);
  });
});
