/**
 * Gases between vessels: numbers only. Each vessel has a volume, a warmth
 * that its sides keep, and so many mol of each gas; p·V = n·R·T holds in all
 * of them at any time. Through a pipe goes the more, the more the pressures
 * differ, and it takes with it what is where it comes from; when the
 * pressures are even, the gases still mix. Reckoned with the values at the
 * end of a step: no step is too long, and a volume may be nothing.
 */

/** J/(mol·K), which is l·kPa/(mol·K) */
export const R = 8.314462618;

export type Node = {
  /** l and K */
  volume: number;
  temperature: number;
  /** of each gas */
  moles: number[];
  /** kPa after the last step, also where there is no room for any gas */
  pressure?: number;
};
export type Link = {
  a: number;
  b: number;
  /** mol/s for each kPa */
  lets: number;
  /** mol/s that change places when nothing flows */
  mixes: number;
};

export const sum = (values: readonly number[]) =>
  values.reduce((all, value) => all + value, 0);
export const pressureOf = ({ volume, temperature, moles }: Node) =>
  volume > 0 ? (sum(moles) * R * temperature) / volume : 0;

/** By Gauss, with the largest first; a row of nothing gives 0. */
const solve = (rows: number[][], right: number[]): number[] => {
  const n = right.length;
  for (let i = 0; i < n; i++) {
    let best = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(rows[k][i]) > Math.abs(rows[best][i])) {
        best = k;
      }
    }
    [rows[i], rows[best]] = [rows[best], rows[i]];
    [right[i], right[best]] = [right[best], right[i]];
    if (Math.abs(rows[i][i]) < 1e-14) {
      continue;
    }
    for (let k = i + 1; k < n; k++) {
      const by = rows[k][i] / rows[i][i];
      if (by) {
        for (let j = i; j < n; j++) {
          rows[k][j] -= by * rows[i][j];
        }
        right[k] -= by * right[i];
      }
    }
  }
  const found = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    if (Math.abs(rows[i][i]) >= 1e-14) {
      let rest = right[i];
      for (let j = i + 1; j < n; j++) {
        rest -= rows[i][j] * found[j];
      }
      found[i] = rest / rows[i][i];
    }
  }
  return found;
};

/** Changes the moles of the nodes; gives mol/s from a to b of each link. */
export const flow = (
  nodes: readonly Node[],
  links: readonly Link[],
  seconds: number,
): number[] => {
  const square = () => nodes.map(() => nodes.map(() => 0));
  const all = nodes.map(({ moles }) => sum(moles));
  // ---- the pressures at the end of the step ----
  const rows = square();
  nodes.forEach(({ volume, temperature }, i) => {
    rows[i][i] = volume / (R * temperature);
  });
  for (const { a, b, lets } of links) {
    const by = lets * seconds;
    rows[a][a] += by;
    rows[a][b] -= by;
    rows[b][b] += by;
    rows[b][a] -= by;
  }
  const pressures = solve(rows, [...all]);
  nodes.forEach((node, i) => {
    node.pressure = pressures[i];
  });
  const flows = links.map(
    ({ a, b, lets }) => lets * (pressures[a] - pressures[b]),
  );
  // ---- and what it is that went ----
  const shares = square();
  nodes.forEach((_, i) => {
    shares[i][i] = all[i];
  });
  links.forEach(({ a, b, mixes }, i) => {
    const by = flows[i] * seconds;
    const both = mixes * seconds;
    // what comes in is as it was there, and makes the place it comes to more
    const [from, to] = by >= 0 ? [a, b] : [b, a];
    shares[to][to] += Math.abs(by) + both;
    shares[to][from] -= Math.abs(by) + both;
    shares[from][from] += both;
    shares[from][to] -= both;
  });
  const kinds = nodes[0]?.moles.length ?? 0;
  for (let k = 0; k < kinds; k++) {
    const found = solve(
      shares.map((row) => [...row]),
      nodes.map(({ moles }) => moles[k]),
    );
    links.forEach(({ a, b, mixes }, i) => {
      const by = flows[i] * seconds;
      const from = by >= 0 ? a : b;
      const went = by * found[from] + mixes * seconds * (found[a] - found[b]);
      nodes[a].moles[k] -= went;
      nodes[b].moles[k] += went;
    });
  }
  return flows;
};
