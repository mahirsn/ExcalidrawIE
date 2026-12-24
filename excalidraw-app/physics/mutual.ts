/**
 * What bodies do to each other from afar: masses pull, charges pull or push.
 * Every pair is reckoned, by the inverse square of the distance between their
 * middles. Two things that both pull each other do it as real masses do when
 * what they `pulls` with goes with their mass (G·M); one alone is taken for
 * so heavy that the others don't move it.
 */
import type { XY } from "./scene";

/** N·m²/µC² */
const COULOMB = 8.9875517923e9 * 1e-12;
/** m: nearer than this, middles count as if they were so far apart */
const NEAREST = 0.05;

export type Mutual = {
  at: XY;
  mass: number;
  /** G·M in m³/s² */
  pulls: number;
  /** µC */
  charge: number;
  /** false: it is ground, and only does something to others */
  moves: boolean;
};

/** N on each, and the J that each has its share of. */
export const between = (all: readonly Mutual[]) => {
  const found = all.map(() => ({
    force: [0, 0] as [number, number],
    stored: 0,
  }));
  for (let i = 0; i < all.length; i++) {
    for (let k = i + 1; k < all.length; k++) {
      const [a, b] = [all[i], all[k]];
      if (!a.moves && !b.moves) {
        continue;
      }
      const charges = COULOMB * a.charge * b.charge;
      if (!charges && !a.pulls && !b.pulls) {
        continue;
      }
      const [dx, dy] = [b.at[0] - a.at[0], b.at[1] - a.at[1]];
      const far = Math.max(NEAREST, Math.hypot(dx, dy));
      // towards the other, over the distance once more for the direction
      const onA = (b.pulls * a.mass - charges) / far ** 3;
      const onB = (a.pulls * b.mass - charges) / far ** 3;
      found[i].force[0] += onA * dx;
      found[i].force[1] += onA * dy;
      found[k].force[0] -= onB * dx;
      found[k].force[1] -= onB * dy;
      const both = a.pulls && b.pulls && a.moves && b.moves ? 2 : 1;
      const stored =
        (charges -
          ((a.moves ? b.pulls * a.mass : 0) +
            (b.moves ? a.pulls * b.mass : 0)) /
            both) /
        far;
      const shares = a.moves && b.moves ? 2 : 1;
      found[i].stored += a.moves ? stored / shares : 0;
      found[k].stored += b.moves ? stored / shares : 0;
    }
  }
  return found;
};
