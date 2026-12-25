/**
 * What goes into a liquid and comes out of it again. A liquid holds so much
 * of a thing, by how warm it is; grains dissolve while there is less in it
 * (Noyes and Whitney: as fast as what is missing, and as their surface), and
 * come back as crystals when there is more. Nothing is lost: each gram is
 * either in the liquid or lies at its bottom.
 *
 * One of many doesn't hinder the others here, and crystals come at once, not
 * only after a while; the liquid is as strong at its top as at its bottom.
 */
import type { Matter } from "./model";

/** m/s: how fast a liquid at rest takes from a heap, and one that is stirred:
 * 2.7e-5 to 1.5e-4 were measured for NaCl (Carletti et al. 2018, doi:10.1021/acs.iecr.7b04730) */
const AT_REST = 3e-6;
const STIRRED = 1.5e-4;
/** speed of what stirs, in m/s, that gives the most, and how it counts */
const FAST = 1;
const POWER = 0.67;
/** crystals have something to begin on: this share of what can be held */
const SEEDS = 1e-3;

/** kg that one kg of a liquid like water holds at a temperature. */
export const holds = (
  { curve, cold, hot }: Pick<Matter, "curve" | "cold" | "hot">,
  /** K */
  temperature: number,
): number => {
  const celsius = temperature - 273.15;
  if (!curve) {
    const share = Math.min(1, Math.max(0, celsius / 100));
    return (
      (cold > 0 && hot > 0
        ? cold * (hot / cold) ** share
        : cold + (hot - cold) * share) / 100
    );
  }
  const next = curve.findIndex(([at]) => at >= celsius);
  if (next <= 0) {
    return curve[next < 0 ? curve.length - 1 : 0][1] / 100;
  }
  const [[a, from], [b, to]] = [curve[next - 1], curve[next]];
  return (from + ((to - from) * (celsius - a)) / (b - a)) / 100;
};

export const dissolves = ({ curve, cold, hot, state }: Matter) =>
  state === "solid" && (!!curve || cold > 0 || hot > 0);

/** m/s that a surface is washed with. */
export const washing = (speed: number) =>
  AT_REST + (STIRRED - AT_REST) * Math.min(1, speed / FAST) ** POWER;

export type Mixture = {
  /** kg in the liquid, and at its bottom */
  dissolved: number;
  grains: number;
};
/** One of the heaps of a thing: grains of a size, and how much there was. */
export type Heap = Mixture & { matter: Matter; poured: number };
export type Around = {
  seconds: number;
  /** kg and kg/m³ of the liquid */
  solvent: number;
  density: number;
  temperature: number;
  /** m/s of what stirs it */
  speed: number;
};

/**
 * kg that go into the liquid from each heap of the same thing, less than
 * nothing for what comes back. What is dissolved of one counts for all.
 */
export const exchange = (
  heaps: readonly Heap[],
  { seconds, solvent, density, temperature, speed }: Around,
): number[] => {
  if (solvent <= 0) {
    // it dried out
    return heaps.map(({ dissolved }) => -dissolved);
  }
  const held = heaps.reduce((sum, { dissolved }) => sum + dissolved, 0);
  const most = heaps.length ? holds(heaps[0].matter, temperature) * solvent : 0;
  const missing = most - held;
  const rates = heaps.map(({ matter, grains, poured, dissolved }) => {
    // m² for each kg of round grains
    const surface = 6 / (matter.density * (matter.grain / 1000));
    // as many grains as were poured in, each smaller by now (Hixson, Crowell)
    const acting = Math.max(
      Math.cbrt(Math.max(poured, grains) * grains * grains),
      // also where a colder liquid holds nothing at all
      missing < 0 ? (SEEDS * Math.max(most, held) * dissolved) / held : 0,
    );
    return (washing(speed) * surface * acting * density * seconds) / solvent;
  });
  const rate = rates.reduce((sum, one) => sum + one, 0);
  // as if by the strength it has afterwards: it never goes beyond
  const by = (missing * rate) / (1 + rate);
  return heaps.map(({ dissolved, grains }, i) =>
    by > 0
      ? Math.min(grains, (by * rates[i]) / rate)
      : by < 0
      ? Math.max(-dissolved, (by * dissolved) / held)
      : 0,
  );
};

/** What there is of a single heap after a while. */
export const step = (
  { dissolved, grains }: Mixture,
  { matter, poured, ...around }: Around & Pick<Heap, "matter" | "poured">,
): Mixture & { into: number } => {
  const [into] = exchange([{ dissolved, grains, matter, poured }], around);
  return { dissolved: dissolved + into, grains: grains - into, into };
};

/** kg/m³ of a liquid with things in it: their volumes add up. */
export const densityWith = (
  density: number,
  parts: readonly { matter: Matter; share: number }[],
) => {
  const [mass, volume] = parts.reduce(
    ([m, v], { matter, share }) => [
      m + share,
      v + share / (matter.dissolved || matter.density),
    ],
    [1, 1 / density],
  );
  return mass / volume;
};
/** The refractive index; `share`: kg for each kg of the liquid. */
export const indexWith = (
  index: number,
  parts: readonly { matter: Matter; share: number }[],
) => {
  const all = parts.reduce((sum, { share }) => sum + share, 1);
  return parts.reduce(
    (sum, { matter, share }) => sum + (matter.bends * share) / all,
    index,
  );
};
