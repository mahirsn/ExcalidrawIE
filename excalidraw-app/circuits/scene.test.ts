import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { drawCircuit } from "./draw";
import { readCircuit } from "./model";
import { createCircuit } from "./scene";

import type { Circuit } from "./model";
import type { XY } from "./scene";

const shared = {
  ...{ angle: 0, isDeleted: false, groupIds: [], boundElements: null },
  strokeColor: "#1e1e1e",
};
const box = (
  id: string,
  [x, y, width, height]: readonly number[],
  circuit: Circuit,
) =>
  ({
    ...shared,
    ...{ id, type: "rectangle", x, y, width, height },
    customData: { circuit },
  } as unknown as ExcalidrawElement);
const wire = (id: string, ...points: XY[]) =>
  ({
    ...shared,
    ...{ id, type: "line", x: points[0][0], y: points[0][1] },
    points: points.map(([x, y]) => [x - points[0][0], y - points[0][1]]),
  } as unknown as ExcalidrawElement);

/** A battery below, a lamp above, a switch on the left. */
const LOOP = [
  box("battery", [100, 280, 80, 40], { is: "battery", volts: 6 }),
  box("lamp", [110, 0, 60, 60], { is: "lamp", ohms: 12 }),
  box("switch", [0, 130, 40, 80], { is: "switch" }),
  wire("a", [100, 300], [20, 300], [20, 212]),
  wire("b", [20, 128], [20, 30], [108, 30]),
  wire("c", [172, 30], [260, 30], [260, 300], [182, 300]),
];
const flowIn = (things: ExcalidrawElement[], id = "lamp") =>
  createCircuit(things, () => undefined)!.read(id)!.amperes;

describe("a drawn circuit", () => {
  it("flows when it is closed, and stops when a switch is tapped", () => {
    const circuit = createCircuit(LOOP, () => undefined)!;
    expect(circuit.read("lamp")!.amperes).toBeCloseTo(0.5, 4);
    expect(circuit.switchAt([20, 170], 0)).toBe("switch");
    expect(circuit.switchAt([140, 30], 0)).toBe(null);
    circuit.flip("switch");
    expect(circuit.isClosed("switch")).toBe(false);
    expect(circuit.read("lamp")!.amperes).toBeCloseTo(0, 9);
    // begun anew, it is as it was drawn
    circuit.tick(1 / 120, 1);
    circuit.tick(1 / 120, 1);
    expect(circuit.isClosed("switch")).toBe(true);
  });

  it("says why a lamp is dark", () => {
    const stateOf = (things: ExcalidrawElement[], id = "lamp") => {
      const { state, touched } = createCircuit(things, () => undefined)!
        .tell()
        .parts.find((part) => part.id === id)!;
      return [state, ...touched];
    };
    const without = (id: string) => LOOP.filter((one) => one.id !== id);
    expect(stateOf(LOOP)).toEqual(["works", true, true]);
    // a wire is missing: the lamp's end, or another one
    expect(stateOf(without("c"))[0]).toBe("loose");
    expect(stateOf(without("c")).slice(1).filter(Boolean)).toHaveLength(1);
    expect(stateOf(without("a"))).toEqual(["open", true, true]);
    expect(stateOf(without("battery"))).toEqual(["unsourced", true, true]);
    const open = LOOP.map((one) =>
      one.id === "switch"
        ? box("switch", [0, 130, 40, 80], { is: "switch", closed: 0 })
        : one,
    );
    expect(stateOf(open)).toEqual(["open", true, true]);
    expect(
      stateOf(
        [
          LOOP[0],
          wire(
            "short",
            [98, 300],
            [60, 300],
            [60, 380],
            [220, 380],
            [220, 300],
            [182, 300],
          ),
        ],
        "battery",
      ),
    ).toEqual(["shorted", true, true]);
    // a ring at the end that nothing touches
    const rings = (things: ExcalidrawElement[]) =>
      drawCircuit(createCircuit(things, () => undefined)!.view()).filter(
        (shape) => shape.kind === "circle" && shape.r === 6,
      ).length;
    expect(rings(LOOP)).toBe(0);
    expect(rings(without("c"))).toBe(2);
  });

  it("branches where a wire ends on another, not where two only cross", () => {
    const branch = [
      box("second", [110, 80, 60, 60], { is: "lamp", ohms: 12 }),
      wire("d", [172, 110], [262, 110]),
    ];
    const met = [...LOOP, ...branch, wire("e", [108, 110], [22, 100])];
    expect(flowIn(met, "second")).toBeCloseTo(0.5, 4);
    expect(flowIn(met, "battery")).toBeCloseTo(1, 4);
    const crossed = [...LOOP, ...branch, wire("e", [108, 110], [-40, 110])];
    expect(flowIn(crossed, "second")).toBeCloseTo(0, 9);
    const { loose, parts } = createCircuit(crossed, () => undefined)!.tell();
    expect(loose).toEqual([{ id: "e", at: [-40, 110] }]);
    expect(parts.every(({ wires }) => wires[0] && wires[1])).toBe(true);
  });

  it("says that a battery is shorted, and stays sound", () => {
    const { parts } = createCircuit(
      [
        box("battery", [100, 280, 80, 40], { is: "battery" }),
        wire("a", [100, 300], [60, 300], [60, 200], [220, 200], [182, 300]),
      ],
      () => undefined,
    )!.tell();
    expect(parts[0].shorted).toBe(true);
    expect(Number.isFinite(parts[0].amperes)).toBe(true);
  });

  it("has no voltage between things that don't hang together", () => {
    const circuit = createCircuit(
      [...LOOP, box("alone", [400, 0, 80, 30], { is: "voltmeter" })],
      () => undefined,
    )!;
    expect(circuit.read("alone")!.voltage).toBeNaN();
    expect(circuit.read("nothing")).toBe(null);
  });

  it("is drawn: dots only while something flows, light from the lamp", () => {
    const circuit = createCircuit(LOOP, () => undefined)!;
    const colors = () =>
      new Set(drawCircuit(circuit.view()).map(({ fill }) => fill));
    expect(colors().has("#f08c00")).toBe(true);
    expect(colors().has("#ffd43b")).toBe(true);
    circuit.flip("switch");
    expect(colors().has("#f08c00")).toBe(false);
    expect(colors().has("#ffd43b")).toBe(false);
  });

  it("is read from a document as far as it is known", () => {
    const of = (circuit: unknown) => readCircuit({ customData: { circuit } });
    expect(of({ is: "battery", volts: 1e9, ohms: 3 })).toEqual({
      ...{ is: "battery", volts: 10000 },
    });
    expect(of({ is: "switch", closed: false })).toEqual({
      ...{ is: "switch", closed: 0 },
    });
    expect(of({ is: "bomb" })).toBe(null);
    expect(createCircuit([wire("a", [0, 0], [9, 9])], () => undefined)).toBe(
      null,
    );
  });
});
