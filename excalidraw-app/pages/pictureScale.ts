/** Pages under each other in one picture, as large as a canvas may be. */
const LONGEST = 16_000;
const MOST_PIXELS = 40_000_000;
const SHARP = 2;
/** scene units between two pages */
export const PICTURE_GAP = 16;

export const pictureSize = (
  pages: readonly { width: number; height: number }[],
) => {
  const width = Math.max(...pages.map((page) => page.width));
  const height =
    pages.reduce((sum, page) => sum + page.height, 0) +
    PICTURE_GAP * (pages.length - 1);
  const scale = Math.min(
    SHARP,
    LONGEST / Math.max(width, height),
    Math.sqrt(MOST_PIXELS / (width * height)),
  );
  return { width, height, scale };
};
