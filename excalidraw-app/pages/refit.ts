/** What a page's zoom becomes when the room for it changes. */
const FILLS = 0.97;

/**
 * A page that filled the width fills it again, but isn't made larger than it
 * was drawn for that; one that no longer fits is made to; others stay.
 */
export const refit = (
  zoom: number,
  pageWidth: number,
  before: number,
  now: number,
) => {
  if (before <= 0 || now <= 0 || Math.abs(before - now) < 1) {
    return zoom;
  }
  const taken = (pageWidth * zoom) / before;
  if (taken > 1 / FILLS) {
    // somebody looks at a part of it
    return zoom;
  }
  const fitting = now / pageWidth;
  if (taken >= FILLS) {
    return Math.min(fitting, Math.max(1, zoom));
  }
  return Math.min(zoom, fitting);
};
