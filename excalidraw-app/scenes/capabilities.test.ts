import { describe, expect, it } from "vitest";

import { CAPABILITIES, tellCapabilities } from "./capabilities";
import { PROPERTIES } from "./properties";
import { EXPERIMENTS, validate } from "./validations";

describe("what the engine says it can do", () => {
  it("names only properties that there are, and all that physics has", () => {
    const known = PROPERTIES.map(({ id }) => id);
    const told = CAPABILITIES.flatMap(({ properties, measurements }) => [
      ...properties,
      ...measurements,
    ]);
    expect(told.filter((id) => !known.includes(id))).toEqual([]);
    const own = PROPERTIES.filter(
      ({ group }) => group === "physics" || group === "measure",
    ).map(({ id }) => id);
    expect(own.filter((id) => !told.includes(id))).toEqual([]);
  });
  it("has an experiment for every law of motion it claims", () => {
    expect(
      CAPABILITIES.filter(
        ({ solver, experimental }) =>
          ["rigid_body", "ray_tracing"].includes(solver!) && experimental,
      ).map(({ id }) => id),
    ).toEqual([]);
    const ids = CAPABILITIES.map(({ id }) => id);
    expect(
      EXPERIMENTS.filter(({ mechanism }) => !ids.includes(mechanism)),
    ).toEqual([]);
  });
  it("says what isn't there", () => {
    const { mechanisms } = tellCapabilities() as any;
    expect(
      mechanisms.some(
        ({ validation }: any) => validation === "not_implemented",
      ),
    ).toBe(true);
    expect((tellCapabilities("spring") as any).properties[0].unit).toBe("N/m");
  });
});

describe("experiments with a known outcome", () => {
  // coarser and finer steps must say the same, within the same bounds
  for (const fine of [0.5, 1, 2]) {
    for (const experiment of EXPERIMENTS) {
      it(`${experiment.id}, steps ×${fine}`, () => {
        const { passed, compared } = validate(experiment, fine);
        expect(
          compared.filter(({ error, tolerance }) => error! > tolerance),
        ).toEqual([]);
        expect(passed).toBe(true);
      });
    }
  }
});
