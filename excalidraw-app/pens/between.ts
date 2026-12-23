/** x, y and how hard the pen was pressed */
export type Sample = readonly [x: number, y: number, pressure: number];

/**
 * Which of the places a pen went through between two points of its stroke
 * have to be kept, so that no other is further than `off` from the line.
 */
export const between = (
  from: Sample,
  samples: readonly Sample[],
  to: Sample,
  off: number,
): Sample[] => {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = dx * dx + dy * dy;
  let furthest = -1;
  let most = off;
  samples.forEach(([x, y], i) => {
    const along = length
      ? Math.max(
          0,
          Math.min(1, ((x - from[0]) * dx + (y - from[1]) * dy) / length),
        )
      : 0;
    const away = Math.hypot(x - from[0] - along * dx, y - from[1] - along * dy);
    if (away > most) {
      furthest = i;
      most = away;
    }
  });
  if (furthest < 0) {
    return [];
  }
  const kept = samples[furthest];
  return [
    ...between(from, samples.slice(0, furthest), kept, off),
    kept,
    ...between(kept, samples.slice(furthest + 1), to, off),
  ];
};
