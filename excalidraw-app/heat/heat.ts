/**
 * Warm things as what they hold: each has an energy, and how warm it is and
 * how much of it is molten or steam follows from that. Heat goes from warm to
 * cold through what joins them, in proportion to the difference.
 *
 * A thing is as warm in its middle as at its edge, it doesn't grow with heat,
 * and steam stays with it: it goes on being warmed and can turn back.
 */
export type Substance = {
  /** K */
  melts: number;
  boils: number;
  /** J/(kg·K) */
  solid: number;
  liquid: number;
  steam: number;
  /** J/kg */
  fusion: number;
  vapor: number;
};

/** At the pressure of the air at the sea; rounded as in school books. */
const known = <T extends string>(all: Record<T, Substance>) => all;
export const SUBSTANCES = known({
  water: {
    ...{ melts: 273.15, boils: 373.15 },
    ...{ solid: 2100, liquid: 4186, steam: 2010 },
    ...{ fusion: 334000, vapor: 2256000 },
  },
  aluminium: {
    ...{ melts: 933.5, boils: 2743 },
    ...{ solid: 897, liquid: 1180, steam: 770 },
    ...{ fusion: 397000, vapor: 10900000 },
  },
  iron: {
    ...{ melts: 1811, boils: 3134 },
    ...{ solid: 449, liquid: 820, steam: 450 },
    ...{ fusion: 247000, vapor: 6090000 },
  },
  copper: {
    ...{ melts: 1357.8, boils: 2835 },
    ...{ solid: 385, liquid: 490, steam: 330 },
    ...{ fusion: 205000, vapor: 4730000 },
  },
});
export type SubstanceName = keyof typeof SUBSTANCES;

export type Warm = {
  id: string;
  substance: Substance;
  /** kg */
  mass: number;
  /** K at the start */
  temperature: number;
};
/** W/K between two of them, or from one to the air (`to`: null). */
export type Joint = { from: string; to: string | null; conducts: number };
export type State = {
  /** K */
  temperature: number;
  /** of its mass, 0 to 1 */
  molten: number;
  steam: number;
  /** J, from ice cold (0 K) on */
  energy: number;
};

/** J/kg that it takes from 0 K to where each change begins and ends. */
const stepsOf = (of: Substance) => {
  const melting = of.solid * of.melts;
  const melted = melting + of.fusion;
  const boiling = melted + of.liquid * (of.boils - of.melts);
  return { melting, melted, boiling, boiled: boiling + of.vapor };
};

export const stateOf = (of: Substance, mass: number, energy: number): State => {
  const own = energy / mass;
  const { melting, melted, boiling, boiled } = stepsOf(of);
  const [temperature, molten, steam] =
    own <= melting
      ? [own / of.solid, 0, 0]
      : own < melted
      ? [of.melts, (own - melting) / of.fusion, 0]
      : own <= boiling
      ? [of.melts + (own - melted) / of.liquid, 1, 0]
      : own < boiled
      ? [of.boils, 1 - (own - boiling) / of.vapor, (own - boiling) / of.vapor]
      : [of.boils + (own - boiled) / of.steam, 0, 1];
  return { temperature, molten, steam, energy };
};

/** At the very point where it melts or boils it hasn't begun to. */
export const energyAt = (of: Substance, mass: number, temperature: number) => {
  const { melted, boiled } = stepsOf(of);
  return (
    mass *
    (temperature <= of.melts
      ? of.solid * temperature
      : temperature <= of.boils
      ? melted + of.liquid * (temperature - of.melts)
      : boiled + of.steam * (temperature - of.boils))
  );
};

/** of the time in which a difference fades: no step is longer */
const FINE = 0.05;
/** steps in a tick at the most */
const PARTS = 200;

export const createHeat = (things: readonly Warm[]) => {
  const place = new Map(things.map(({ id }, i) => [id, i]));
  let energies: number[] = [];
  /** J that came from heaters, and that went to the air */
  let [given, lost] = [0, 0];

  const begin = () => {
    energies = things.map((one) =>
      energyAt(one.substance, one.mass, one.temperature),
    );
    [given, lost] = [0, 0];
  };
  begin();

  const at = (i: number, from = energies) =>
    stateOf(things[i].substance, things[i].mass, from[i]);

  return {
    /** `watts` that each is heated with (below 0: cooled), `air` in K. */
    tick: (
      seconds: number,
      joints: readonly Joint[],
      watts: ReadonlyMap<string, number>,
      air: number,
    ) => {
      const least = things.map(
        ({ substance: { solid, liquid, steam }, mass }) =>
          mass * Math.min(solid, liquid, steam),
      );
      const joined = new Map<string, number>();
      for (const id of joints.flatMap(({ from, to }) => [from, to ?? from])) {
        joined.set(id, (joined.get(id) ?? 0) + 1);
      }
      const links = joints.flatMap(({ from, to, conducts }) => {
        const [a, b] = [place.get(from), to === null ? null : place.get(to)];
        return a === undefined || b === undefined || a === b
          ? []
          : [
              {
                ...{ a, b },
                // what is quicker than this is even within the tick anyway
                conducts: Math.min(
                  conducts,
                  ...[a, b ?? a].map(
                    (i) =>
                      (least[i] * PARTS) /
                      (2 * seconds * joined.get(things[i].id)!),
                  ),
                ),
              },
            ];
      });
      const own = things.map(({ id }) => watts.get(id) ?? 0);
      const flows = (from: number[]) => {
        const warm = things.map((_, i) => at(i, from).temperature);
        // nothing gets colder than cold
        const heated = own.map((w, i) => (w < 0 && warm[i] <= 1 ? 0 : w));
        const into = [...heated];
        let away = 0;
        for (const { a, b, conducts } of links) {
          const flow = conducts * (warm[a] - (b === null ? air : warm[b]));
          into[a] -= flow;
          if (b === null) {
            away += flow;
          } else {
            into[b] += flow;
          }
        }
        return { into, away, heat: heated.reduce((sum, w) => sum + w, 0) };
      };
      const quickest = things.reduce((most, _, i) => {
        const all = links.reduce(
          (sum, { a, b, conducts }) =>
            a === i || b === i ? sum + conducts : sum,
          0,
        );
        return Math.max(most, all / least[i]);
      }, 0);
      const parts = Math.min(
        PARTS,
        Math.max(1, Math.ceil((seconds * quickest) / FINE)),
      );
      const dt = seconds / parts;
      for (let n = 0; n < parts; n++) {
        const first = flows(energies);
        const then = flows(energies.map((e, i) => e + first.into[i] * dt));
        energies = energies.map((e, i) =>
          Math.max(0, e + ((first.into[i] + then.into[i]) / 2) * dt),
        );
        given += ((first.heat + then.heat) / 2) * dt;
        lost += ((first.away + then.away) / 2) * dt;
      }
    },
    /** J at once, from or to something else */
    give: (id: string, joules: number) => {
      const i = place.get(id);
      if (i !== undefined) {
        // it has no more to give than it holds
        const then = Math.max(0, energies[i] + joules);
        given += then - energies[i];
        energies[i] = then;
      }
    },
    read: (id: string): State | null => {
      const i = place.get(id);
      return i === undefined ? null : at(i);
    },
    /** J: what all hold, what came in and what went to the air */
    totals: () => ({
      held: energies.reduce((sum, one) => sum + one, 0),
      ...{ given, lost },
    }),
    reset: begin,
  };
};
export type Heat = ReturnType<typeof createHeat>;
