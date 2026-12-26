/**
 * Steam that leaves its liquid, with its mass and all heat that it took. In a
 * closed room it gathers; in the open it rises. Where it meets what is colder
 * than its boiling point it is water again there, and gives back the heat of
 * boiling. What meets nothing goes away.
 *
 * All of it is at the pressure of the air at the sea, in a room too: one with
 * a loose lid. Pure steam is invisible; what is painted are only tracers.
 */
import type { Heat, Substance } from "./heat";

/** J/(mol·K), and Pa of the air at the sea */
const GAS = 8.314462618;
const AIR_PRESSURE = 101_325;

export type Pool = {
  id: string;
  substance: Substance;
  /** g/mol; 0: nobody knows, and it doesn't dry up below its boiling point */
  molar: number;
  /** m² of its surface */
  area: number;
  /** m/s at which the air takes what has evaporated */
  dries: number;
};
/** What steam meets: W/K that it gives to it. */
export type Cold = { id: string; conducts: number };
export type Ways = { room: string | null; cold: readonly Cold[] };
type Amount = { kg: number; joules: number };

/** kg/m³ of what is right above a liquid, by Clausius and Clapeyron. */
export const densityOver = (
  { boils, vapor }: Substance,
  molar: number,
  temperature: number,
) => {
  const mol = molar / 1000;
  const pressure =
    AIR_PRESSURE *
    Math.exp(((-vapor * mol) / GAS) * (1 / temperature - 1 / boils));
  return (pressure * mol) / (GAS * temperature);
};

type HeldVapor = {
  rooms: ReadonlyMap<string, Amount & { room: string }>;
  films: ReadonlyMap<string, Amount>;
  gone: ReadonlyMap<string, Amount>;
  gave: ReadonlyMap<string, number>;
  flows: ReadonlyMap<string, number>;
};

export const createVapor = (heat: Heat, pools: readonly Pool[]) => {
  /** by room and what it is steam of */
  const rooms = new Map<string, Amount & { room: string }>();
  const films = new Map<string, Amount>();
  const gone = new Map<string, Amount>();
  const gave = new Map<string, number>();
  /** kg/s of late, for the eye */
  const flows = new Map<string, number>();

  const add = (to: Map<string, Amount>, id: string, more: Amount) => {
    const { kg, joules } = to.get(id) ?? { kg: 0, joules: 0 };
    to.set(id, { kg: kg + more.kg, joules: joules + more.joules });
  };

  /** Some of it is water again; what is left of it comes back. */
  const condense = (
    steam: Amount,
    { substance }: Pool,
    cold: readonly Cold[],
    seconds: number,
    /** J that each took in this step from others */
    took: Map<string, number>,
  ): Amount => {
    if (steam.kg <= 0) {
      return steam;
    }
    const liquid = heat.liquidAtBoiling(substance);
    const gives = steam.joules / steam.kg - liquid;
    const wants = cold.map(({ id, conducts }) => {
      const joules = Math.min(
        conducts *
          seconds *
          (substance.boils - (heat.read(id)?.temperature ?? Infinity)) -
          (took.get(id) ?? 0),
        // it doesn't get warmer than the steam is
        heat.until(id, substance.boils) / 2,
      );
      return Math.max(0, joules / gives);
    });
    const all = wants.reduce((sum, one) => sum + one, 0);
    const share = all > steam.kg ? steam.kg / all : 1;
    let left = steam.kg;
    cold.forEach(({ id }, i) => {
      const kg = wants[i] * share;
      if (kg > 0) {
        left -= kg;
        took.set(id, (took.get(id) ?? 0) + kg * gives);
        const own = pools.find((pool) => pool.id === id);
        if (own?.substance === substance) {
          heat.pour(id, { kg, joules: kg * (liquid + gives) });
        } else {
          heat.pass(id, kg * gives);
          add(films, id, { kg, joules: kg * liquid });
        }
      }
    });
    left = Math.max(0, left);
    return { kg: left, joules: (steam.joules / steam.kg) * left };
  };

  return {
    tick: (seconds: number, waysOf: (id: string) => Ways) => {
      const took = new Map<string, number>();
      /** each room once, however many boil in it */
      const filled = new Map<string, { pool: Pool; cold: Map<string, Cold> }>();
      for (const pool of pools) {
        const { id, substance, molar, area, dries } = pool;
        const { room, cold } = waysOf(id);
        const steam = heat.boilOff(id);
        const state = heat.read(id);
        if (dries && molar && !room && state?.molten && !state.steam) {
          // the air around is dry
          const kg =
            dries * area * densityOver(substance, molar, state.temperature);
          const more = heat.evaporate(id, kg * seconds);
          steam.kg += more.kg;
          steam.joules += more.joules;
        }
        gave.set(id, (gave.get(id) ?? 0) + steam.kg);
        const rate = steam.kg / seconds;
        const late = Math.min(1, seconds * 4);
        flows.set(id, (flows.get(id) ?? 0) * (1 - late) + rate * late);
        if (room === null) {
          add(gone, id, condense(steam, pool, cold, seconds, took));
          continue;
        }
        const key = `${room} ${substance.boils} ${substance.vapor}`;
        const { kg, joules } = rooms.get(key) ?? { kg: 0, joules: 0 };
        rooms.set(key, {
          ...{ kg: kg + steam.kg, joules: joules + steam.joules, room },
        });
        const all = filled.get(key)?.cold ?? new Map<string, Cold>();
        cold.forEach((one) => all.set(one.id, one));
        filled.set(key, { pool, cold: all });
      }
      filled.forEach(({ pool, cold }, key) => {
        const { room, ...steam } = rooms.get(key)!;
        rooms.set(key, {
          ...condense(steam, pool, [...cold.values()], seconds, took),
          room,
        });
      });
    },
    hold: () => ({
      ...{ rooms: new Map(rooms), films: new Map(films) },
      ...{ gone: new Map(gone), gave: new Map(gave), flows: new Map(flows) },
    }),
    takeOver: (held: HeldVapor, isSame: (id: string) => boolean) => {
      held.rooms.forEach((one, key) => {
        if (isSame(one.room)) {
          rooms.set(key, one);
        } else {
          // its walls are gone, and it with them
          add(gone, one.room, one);
        }
      });
      held.films.forEach((one, id) => isSame(id) && films.set(id, one));
      held.gone.forEach((one, id) => add(gone, id, one));
      held.gave.forEach((one, id) => isSame(id) && gave.set(id, one));
      held.flows.forEach((one, id) => isSame(id) && flows.set(id, one));
    },
    /** kg that a body has given off, and that lies on it. */
    gave: (id: string) => gave.get(id) ?? 0,
    wet: (id: string) => films.get(id)?.kg ?? 0,
    flow: (id: string) => flows.get(id) ?? 0,
    /** kg of steam in a room, or in all of them */
    within: (id?: string) =>
      [...rooms.values()].reduce(
        (sum, { room, kg }) => (!id || room === id ? sum + kg : sum),
        0,
      ),
    /** kg and J that are no more in any body */
    totals: () => {
      const sum = (all: Iterable<Amount>) =>
        [...all].reduce(
          (most, { kg, joules }) => ({
            kg: most.kg + kg,
            joules: most.joules + joules,
          }),
          { kg: 0, joules: 0 },
        );
      return {
        inRooms: sum(rooms.values()),
        condensed: sum(films.values()),
        escaped: sum(gone.values()),
      };
    },
  };
};
export type Vapor = ReturnType<typeof createVapor>;
