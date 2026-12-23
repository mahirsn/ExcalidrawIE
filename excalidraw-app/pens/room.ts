/** What gives way when room is made in a page of writing. */
export type Box = {
  id: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** in scene units: letters of a line go up and down as much */
const LOOSE = 6;

/**
 * Down: the line that is held, and all below it. Across: what is held, and
 * what follows it in its line.
 */
export const givesWay = (
  boxes: readonly Box[],
  held: Box,
  axis: "x" | "y",
): Set<string> => {
  const height = held.bottom - held.top;
  // the letters beside a small one, like a dot, are of its line too
  const line = boxes.filter(
    ({ top, bottom }) =>
      Math.min(bottom, held.bottom) - Math.max(top, held.top) >
      Math.min(height, bottom - top) * 0.5 - LOOSE,
  );
  if (axis === "x") {
    return new Set(
      line.filter(({ left }) => left >= held.left).map(({ id }) => id),
    );
  }
  const near = line.filter(({ bottom, top }) => bottom - top < height * 3);
  const top = Math.min(held.top, ...near.map(({ top }) => top));
  return new Set(boxes.filter((box) => box.top >= top).map(({ id }) => id));
};
