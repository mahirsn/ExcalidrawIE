/** px: how high the bar of a scene is, with the gap below it */
export const HIGH = 46;
const TOOLS = 68;
/** px at the top of the screen that the tools take, below what the device has */
export const toolsHigh = () => {
  const editor = document.querySelector(".excalidraw");
  const inset = editor && getComputedStyle(editor).getPropertyValue("--sat");
  return TOOLS + (parseFloat(inset || "") || 0);
};

const GAP = 60;

/**
 * The nearest empty place for a box: to the right of what is in its way, or
 * below it when there are pages, which have an end to the right.
 */
export const freePlace = (
  [x, y]: readonly [number, number],
  width: number,
  height: number,
  taken: readonly (readonly [number, number, number, number])[],
  isBelow = false,
): [number, number] => {
  const place: [number, number] = [x, y];
  // each time something is left behind for good
  for (let i = 0; i <= taken.length; i++) {
    const inWay = taken.filter(
      ([x1, y1, x2, y2]) =>
        x1 < place[0] + width &&
        x2 > place[0] &&
        y1 < place[1] + height &&
        y2 > place[1],
    );
    if (!inWay.length) {
      break;
    }
    if (isBelow) {
      place[1] = Math.round(Math.max(...inWay.map((box) => box[3])) + GAP);
    } else {
      place[0] = Math.round(Math.max(...inWay.map((box) => box[2])) + GAP);
    }
  }
  return place;
};

/**
 * Where a tool goes that may lie over things: the first empty place inside,
 * row by row, or the corner if there is none.
 */
export const placeWithin = (
  [x1, y1, x2, y2]: readonly [number, number, number, number],
  width: number,
  height: number,
  taken: readonly (readonly [number, number, number, number])[],
  gap = 20,
): [number, number] => {
  for (let y = y1 + gap; y + height + gap <= y2; y += gap) {
    for (let x = x1 + gap; x + width + gap <= x2; x += gap) {
      if (
        !taken.some(
          ([left, top, right, bottom]) =>
            left < x + width && right > x && top < y + height && bottom > y,
        )
      ) {
        return [x, y];
      }
    }
  }
  return [x1 + gap, y1 + gap];
};
