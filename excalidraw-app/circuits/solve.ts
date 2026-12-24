/**
 * Kirchhoff's laws: what flows into a place flows out of it again, and each
 * branch lets through what its conductance and the voltage at it say.
 */

/** From one place to another flows `conductance`·(V₁ − V₂) + `drive`. */
export type Branch = {
  from: number;
  to: number;
  /** 1/Ω; 0 lets nothing through */
  conductance: number;
  /** A, of a source in it */
  drive: number;
};

/** Which places hang together, by the number of one of them. */
export const islandsOf = (count: number, branches: readonly Branch[]) => {
  const parent = Array.from({ length: count }, (_, i) => i);
  const rootOf = (i: number): number => {
    let root = i;
    while (parent[root] !== root) {
      root = parent[root];
    }
    return root;
  };
  for (const { from, to, conductance } of branches) {
    if (conductance > 0) {
      parent[rootOf(from)] = rootOf(to);
    }
  }
  return parent.map((_, i) => rootOf(i));
};

/** V of every place; one of each island is 0. */
export const solve = (count: number, branches: readonly Branch[]) => {
  const islands = islandsOf(count, branches);
  // those that aren't 0 by choice
  const order = islands.flatMap((root, i) => (root === i ? [] : [i]));
  const rowOf = new Map(order.map((place, row) => [place, row]));
  const size = order.length;
  const rows = order.map(() => new Float64Array(size + 1));
  for (const { from, to, conductance, drive } of branches) {
    if (conductance <= 0) {
      continue;
    }
    for (const [here, there, sign] of [
      [from, to, 1],
      [to, from, -1],
    ]) {
      const row = rowOf.get(here);
      if (row === undefined) {
        continue;
      }
      rows[row][row] += conductance;
      const other = rowOf.get(there);
      if (other !== undefined) {
        rows[row][other] -= conductance;
      }
      rows[row][size] -= sign * drive;
    }
  }
  for (let i = 0; i < size; i++) {
    let best = i;
    for (let k = i + 1; k < size; k++) {
      if (Math.abs(rows[k][i]) > Math.abs(rows[best][i])) {
        best = k;
      }
    }
    [rows[i], rows[best]] = [rows[best], rows[i]];
    for (let k = i + 1; k < size; k++) {
      const share = rows[k][i] / rows[i][i];
      if (share) {
        for (let j = i; j <= size; j++) {
          rows[k][j] -= share * rows[i][j];
        }
      }
    }
  }
  const volts = new Float64Array(count);
  for (let i = size - 1; i >= 0; i--) {
    let rest = rows[i][size];
    for (let j = i + 1; j < size; j++) {
      rest -= rows[i][j] * volts[order[j]];
    }
    volts[order[i]] = rest / rows[i][i];
  }
  return { volts, islands };
};
