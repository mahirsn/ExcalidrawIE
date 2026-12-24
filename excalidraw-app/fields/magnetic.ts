/**
 * What a field does to a charge that goes through it. Magnetic fields point
 * out of the page (+) or into it (−); y is downwards.
 */
export type XY = readonly [number, number];

/**
 * The speed after a step, by Boris: half of what the electric field gives, a
 * turn by the magnetic one, the other half. The turn takes and gives no
 * energy, however long the step is.
 */
export const throughField = (
  [vx, vy]: XY,
  /** µC over kg */
  chargeOverMass: number,
  /** V/m */
  [ex, ey]: XY,
  /** T */
  magnetic: number,
  /** s */
  step: number,
): [number, number] => {
  const half = (chargeOverMass * 1e-6 * step) / 2;
  const [ax, ay] = [vx + half * ex, vy + half * ey];
  // the exact turn: seen on the page, a positive charge goes round clockwise
  // in a field that points out of it
  const angle = 2 * half * magnetic;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [ax * cos - ay * sin + half * ex, ax * sin + ay * cos + half * ey];
};
