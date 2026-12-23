/**
 * Where on the paper the pad writes. The part it shows is a box that goes
 * along a line, and from its end to the beginning of the next. All in scene
 * units.
 */
export type Box = { x: number; y: number; width: number; height: number };
export type Line = {
  /** where lines begin and end */
  left: number;
  right: number;
  /** from one line to the next */
  gap: number;
};

/** how far it goes at once, as a part of its width: some of it stays in view */
const STRIDE = 0.6;
/** ink beyond this part of the pad means that it is full */
export const FULL = 0.75;

export const nextLine = (box: Box, { left, gap }: Line): Box => ({
  ...box,
  x: left,
  y: box.y + gap,
});

export const forward = (box: Box, line: Line): Box => {
  const last = Math.max(line.left, line.right - box.width);
  return box.x >= last - 1
    ? nextLine(box, line)
    : { ...box, x: Math.min(last, box.x + box.width * STRIDE) };
};

export const back = (box: Box, line: Line): Box => {
  if (box.x > line.left + 1) {
    return { ...box, x: Math.max(line.left, box.x - box.width * STRIDE) };
  }
  return {
    ...box,
    x: Math.max(line.left, line.right - box.width),
    y: box.y - line.gap,
  };
};

const isOn = ({ x, y, width, height }: Box, page: Box) =>
  x < page.x + page.width &&
  x + width > page.x &&
  y + height / 2 >= page.y &&
  y + height / 2 <= page.y + page.height;

export const pageOf = <T extends Box>(box: Box, pages: readonly T[]) =>
  pages.find((page) => isOn(box, page));

/** From the end of a page it goes to the next one, and never off the paper. */
export const keepOnPages = (
  from: Box,
  to: Box,
  pages: readonly Box[],
  gap: number,
): Box => {
  const page = pageOf(from, pages);
  if (!page || isOn(to, page)) {
    return to;
  }
  const down = to.y > from.y;
  const other = pages[pages.indexOf(page) + (down ? 1 : -1)];
  return other
    ? {
        ...to,
        x: other.x + to.x - page.x,
        y: down ? other.y + gap : other.y + other.height - to.height,
      }
    : from;
};

/** How far the view has to go for all of it to be seen, on one axis. */
export const pushInto = (
  from: number,
  to: number,
  start: number,
  end: number,
) =>
  from < start ? start - from : to > end ? Math.max(end - to, start - from) : 0;
