/** Where a menu goes so that all of it is seen: numbers only. */

export type Edges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

const GAP = 4;

/** What is free above the buttons in the corners below a menu. */
export const aboveButtons = (
  menu: Edges,
  anchor: Edges,
  free: Edges,
  buttons: readonly Edges[],
): Edges => ({
  ...free,
  bottom: Math.min(
    free.bottom,
    ...buttons
      .filter(
        ({ left, top, right }) =>
          left < menu.right && right > menu.left && top > anchor.bottom,
      )
      .map(({ top }) => top - 2 * GAP),
  ),
});

/**
 * How far a menu is moved so that it doesn't lie on something, as a scene it
 * sets: to its right, below it, or to its left. Null where it fits nowhere.
 */
export const placeBeside = (
  menu: Edges,
  anchor: Edges,
  free: Edges,
  thing: Edges,
) => {
  const wide = menu.right - menu.left;
  const high = menu.bottom - menu.top;
  if (high > free.bottom - free.top) {
    return null;
  }
  const under = Math.max(
    free.top,
    Math.min(anchor.bottom + GAP, free.bottom - high),
  );
  const level = Math.max(free.left, Math.min(menu.left, free.right - wide));
  const spots = [
    { left: thing.right + 2 * GAP, top: under },
    { left: level, top: Math.max(thing.bottom, anchor.bottom) + 2 * GAP },
    { left: thing.left - 2 * GAP - wide, top: under },
  ];
  const spot = spots.find(
    ({ left, top }) =>
      left >= free.left &&
      left + wide <= free.right &&
      top + high <= free.bottom &&
      // never over its own button
      (left >= anchor.right ||
        left + wide <= anchor.left ||
        top >= anchor.bottom),
  );
  return (
    spot && {
      ...{ x: spot.left - menu.left, y: spot.top - menu.top },
      maxHeight: free.bottom - spot.top,
    }
  );
};

/**
 * How far a menu below its button is moved, and how high it may be: to the
 * side where it would be cut off, and above the button if there is more room.
 */
export const placeMenu = (
  menu: Edges,
  /** what it belongs to, and must not cover */
  anchor: Edges,
  free: Edges,
) => {
  const wide = menu.right - menu.left;
  const high = menu.bottom - menu.top;
  // the left end counts when it is wider than what is free
  const x =
    Math.max(free.left, Math.min(menu.left, free.right - wide)) - menu.left;
  const isAbove = menu.bottom <= anchor.top;
  const gap = Math.max(
    GAP,
    isAbove ? anchor.top - menu.bottom : menu.top - anchor.bottom,
  );
  const above = anchor.top - gap - free.top;
  const below = free.bottom - anchor.bottom - gap;
  // it stays on its side while it fits there
  const [own, other] = isAbove ? [above, below] : [below, above];
  const turns = high > own && other > own;
  const room = Math.max(0, turns ? other : own);
  const seen = Math.min(high, room);
  const top = isAbove !== turns ? anchor.top - gap - seen : anchor.bottom + gap;
  return { x, y: top - menu.top, maxHeight: room };
};
