import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createSession } from "../scenes/session";

import { createFieldDrawer } from "./draw";
import { equalPotential, fieldLines, potentialAt } from "./electric";
import { throughField } from "./magnetic";

const REGION = { from: [-4, -3], to: [4, 3] } as const;
const PLUS = { at: [-1, 0], charge: 5 } as const;
const MINUS = { at: [1, 0], charge: -5 } as const;

const drawn = (
  id: string,
  type: string,
  [x, y, width, height]: readonly number[],
  physics: Record<string, unknown>,
) =>
  ({
    ...{ id, type, x, y, width, height, angle: 0, isDeleted: false },
    ...{ locked: false, groupIds: [], frameId: null, version: 1 },
    ...{ strokeColor: "#1e1e1e", boundElements: null },
    customData: { physics },
  } as unknown as ExcalidrawElement);

describe("field lines", () => {
  it("go from + to −, and keep what a line of two charges keeps", () => {
    const lines = fieldLines([PLUS, MINUS], REGION, 0.02);
    expect(lines.length > 12).toBe(true);
    expect(lines.every((line) => line[line.length - 1] !== PLUS.at)).toBe(true);
    for (const line of lines) {
      // the sum of q·cos θ is the same all along one
      const kept = line
        .slice(2, -2)
        .map(
          ([x, y]) =>
            (x + 1) / Math.hypot(x + 1, y) - (x - 1) / Math.hypot(x - 1, y),
        );
      expect(Math.max(...kept) - Math.min(...kept) < 0.002).toBe(true);
    }
  });

  it("are none without charges, and as many as the charge is large", () => {
    expect(fieldLines([], REGION, 0.05)).toEqual([]);
    const from = (charge: number) =>
      fieldLines([{ ...PLUS, charge }, MINUS], REGION, 0.05).filter(
        ([first]) => first === PLUS.at,
      ).length;
    expect(from(10)).toBe(16);
    expect(from(2.5)).toBe(8);
  });

  it("have lines of equal potential where it is that", () => {
    const pieces = equalPotential([PLUS, MINUS], REGION, [0, 20_000], 0.05);
    for (const { level, from, to } of pieces) {
      const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2] as const;
      const now = potentialAt([PLUS, MINUS], middle);
      expect(Math.abs(now - level) < 400).toBe(true);
    }
    // half way between two like that there is none
    expect(
      pieces
        .filter(({ level }) => !level)
        .every(({ from }) => Math.abs(from[0]) < 1e-9),
    ).toBe(true);
  });
});

describe("a charge in a zone", () => {
  it("keeps its speed in a magnetic field, however long a step is", () => {
    const [x, y] = throughField([3, 4], 1e5, [0, 0], 500, 0.1);
    expect(Math.hypot(x, y)).toBeCloseTo(5, 9);
  });

  it("feels it only inside, and only if it has a charge", () => {
    const zone = drawn("zone", "rectangle", [0, 0, 400, 400], {
      ...{ behaves: "field", magnetic: 20 },
    });
    const grain = (id: string, y: number, charge: number) =>
      drawn(id, "ellipse", [190, y, 20, 20], {
        ...{ gravity: 0, mass: 0.01, charge, speedX: 1, collides: false },
      });
    const session = createSession([
      ...[zone, grain("in", 100, 1000), grain("plain", 200, 0)],
      // so far from the first that it doesn't matter to it
      grain("out", 9_000_000, 1000),
    ]);
    for (let i = 0; i < 30; i++) {
      session.tick();
    }
    const speed = Object.fromEntries(
      session.state().bodies.map(({ id, vy }) => [id, vy]),
    );
    expect(Math.abs(speed.in) > 0.3).toBe(true);
    expect(speed.plain).toBeCloseTo(0, 9);
    expect(Math.abs(speed.out) < 1e-3).toBe(true);
  });

  it("is drawn with its marks and signs, and only what is asked for", () => {
    const draw = createFieldDrawer();
    const now = {
      charges: [
        { ids: ["a"], ...PLUS },
        { ids: ["b"], ...MINUS },
      ],
      zones: [],
      magnets: { poles: [], wires: [] },
      magneticAt: () => [0, 0] as const,
      zoneAt: () => [0, 0] as const,
    };
    const area = [-400, -300, 800, 600] as const;
    const none = { fieldLines: false, potentials: false };
    expect(draw(now, area, none)).toEqual([]);
    const lines = draw(now, area, { ...none, fieldLines: true });
    const both = draw(now, area, { fieldLines: true, potentials: true });
    expect(lines.length > 20 && both.length > lines.length).toBe(true);
    expect(
      both.flatMap((shape) => (shape.kind === "text" ? [shape.text] : [])),
    ).toEqual(["+", "−"]);
  });
});
