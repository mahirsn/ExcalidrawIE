import { describe, expect, it } from "vitest";

import { SUBSTANCES, createHeat, energyAt, stateOf } from "./heat";

import type { Joint } from "./heat";

const { water, aluminium, copper, iron } = SUBSTANCES;
const NONE = new Map<string, number>();
const run = (
  heat: ReturnType<typeof createHeat>,
  seconds: number,
  joints: readonly Joint[],
  watts: ReadonlyMap<string, number> = NONE,
  each = 1 / 120,
) => {
  for (let i = 0; i < Math.round(seconds / each); i++) {
    heat.tick(each, joints, watts, 293.15);
  }
};

describe("heat", () => {
  it("knows a temperature from an energy and back, on every side", () => {
    for (const of of [water, aluminium, copper, iron]) {
      for (const t of [10, of.melts - 5, of.melts + 5, of.boils + 50]) {
        expect(stateOf(of, 2, energyAt(of, 2, t)).temperature).toBeCloseTo(
          t,
          6,
        );
      }
    }
  });

  it("warms ice, melts it, warms water and boils it: m·c·ΔT and m·L", () => {
    const watts = new Map([["ice", 1000]]);
    const make = () =>
      createHeat([
        { id: "ice", substance: water, mass: 0.1, temperature: 253.15 },
      ]);
    // s with 1 kW for each part, reckoned by hand
    const warming = (0.1 * 2100 * 20) / 1000;
    const melting = (0.1 * 334000) / 1000;
    const heating = (0.1 * 4186 * 100) / 1000;
    const half = make();
    run(half, warming + melting / 2, [], watts, 0.01);
    expect(half.read("ice")!.temperature).toBe(273.15);
    expect(Math.abs(half.read("ice")!.molten - 0.5)).toBeLessThan(0.001);
    const warm = make();
    run(warm, warming + melting + heating / 2, [], watts, 0.01);
    expect(Math.abs(warm.read("ice")!.temperature - 323.15)).toBeLessThan(0.05);
    const boiling = make();
    run(boiling, warming + melting + heating + 22.56, [], watts, 0.01);
    expect(boiling.read("ice")!.temperature).toBe(373.15);
    expect(Math.abs(boiling.read("ice")!.steam - 0.1)).toBeLessThan(0.001);
  });

  it("brings two to one temperature, the mean by m·c", () => {
    const heat = createHeat([
      { id: "hot", substance: copper, mass: 1, temperature: 363.15 },
      { id: "cold", substance: water, mass: 0.5, temperature: 293.15 },
    ]);
    const before = heat.totals().held;
    run(heat, 60, [{ from: "hot", to: "cold", conducts: 100 }]);
    const [a, b] = [385, 0.5 * 4186];
    const mean = (a * 363.15 + b * 293.15) / (a + b);
    expect(heat.read("hot")!.temperature).toBeCloseTo(mean, 3);
    expect(heat.read("cold")!.temperature).toBeCloseTo(mean, 3);
    expect(Math.abs(heat.totals().held / before - 1)).toBeLessThan(1e-9);
  });

  it("cools as Newton says, the same with all steps", () => {
    const want = 293.15 + 100 * Math.exp(-(20 * 10) / 449);
    for (const each of [1 / 240, 1 / 120, 1 / 60, 1]) {
      const heat = createHeat([
        { id: "iron", substance: iron, mass: 1, temperature: 393.15 },
      ]);
      run(heat, 10, [{ from: "iron", to: null, conducts: 20 }], NONE, each);
      expect(Math.abs(heat.read("iron")!.temperature - want)).toBeLessThan(
        0.01,
      );
    }
  });

  it("ice in warm water: what melts is what the water gave", () => {
    const heat = createHeat([
      { id: "ice", substance: water, mass: 0.2, temperature: 273.15 },
      { id: "water", substance: water, mass: 0.5, temperature: 293.15 },
    ]);
    run(heat, 120, [{ from: "ice", to: "water", conducts: 200 }]);
    const melted = (0.5 * 4186 * 20) / 334000 / 0.2;
    expect(Math.abs(heat.read("ice")!.molten - melted)).toBeLessThan(0.001);
    expect(heat.read("water")!.temperature).toBeCloseTo(273.15, 2);
  });

  it("loses no energy, with heaters, coolers and air", () => {
    const heat = createHeat([
      { id: "a", substance: water, mass: 0.05, temperature: 250 },
      { id: "b", substance: aluminium, mass: 0.3, temperature: 500 },
    ]);
    const before = heat.totals().held;
    run(
      heat,
      40,
      [
        { from: "a", to: "b", conducts: 30 },
        { from: "b", to: null, conducts: 5 },
      ],
      new Map([
        ["a", 800],
        ["b", -100],
      ]),
    );
    const { held, given, lost } = heat.totals();
    expect(Math.abs((held - before) / (given - lost) - 1)).toBeLessThan(1e-9);
  });

  it("stays in bounds with much heat in a tiny thing", () => {
    const heat = createHeat([
      { id: "a", substance: copper, mass: 0.001, temperature: 1000 },
      { id: "b", substance: copper, mass: 0.001, temperature: 300 },
    ]);
    heat.tick(1, [{ from: "a", to: "b", conducts: 1000 }], NONE, 293.15);
    for (const id of ["a", "b"]) {
      expect(Number.isFinite(heat.read(id)!.temperature)).toBe(true);
      expect(heat.read(id)!.temperature).toBeLessThan(1000);
      expect(heat.read(id)!.temperature).toBeGreaterThan(299);
    }
  });
});
