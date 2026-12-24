/** Where a menu goes so that all of it is seen: numbers only. */

export type Edges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

const GAP = 4;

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
