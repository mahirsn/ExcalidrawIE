/** What can be read of light: images, angles, and what comes to a screen. */
import { imageOf } from "./trace";

import type { XY } from "./surfaces";
import type { Light, Piece, Thing } from "./trace";

export type Formed = {
  source: string;
  through: string;
  at: XY;
  isReal: boolean;
  /** units from the middle of the lens or mirror, along its axis; the image
   * counts below 0 if light only seems to come from there */
  object: number;
  image: number;
  /** below 0 it is upside down */
  times: number;
  blur: number;
};

/** The middle of a lens or mirror, and the way straight away from it. */
const axisOf = ({ points }: Thing): { at: XY; way: XY } => {
  const [a, b] = [points[0], points[points.length - 1]];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const way: XY = [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
  const half = (points.length - 1) / 2;
  const [one, two] = [points[Math.floor(half)], points[Math.ceil(half)]];
  return { at: [(one[0] + two[0]) / 2, (one[1] + two[1]) / 2], way };
};

/** Images that lenses and mirrors make of sources whose light parts. */
export const imagesOfSources = (
  things: readonly Thing[],
  light: Light,
): Formed[] => {
  const seen = new Set<string>();
  const formed: Formed[] = [];
  for (const { source, after, passed } of light.pieces) {
    if (!after || passed || seen.has(`${source} ${after}`)) {
      continue;
    }
    seen.add(`${source} ${after}`);
    const found = imageOf(light, source, after);
    const from = things.find(({ id }) => id === source);
    const through = things.find(({ id }) => id === after);
    if (!found || !from || !through) {
      continue;
    }
    const { at, way } = axisOf(through);
    const along = ([x, y]: XY) => (x - at[0]) * way[0] + (y - at[1]) * way[1];
    const object = Math.abs(along(from.points[from.points.length - 1]));
    const image = Math.abs(along(found.at)) * (found.isReal ? 1 : -1);
    formed.push({
      ...{ source, through: after, ...found, object, image },
      times: object ? -image / object : 0,
    });
  }
  return formed;
};

/** And of objects, those that are not infinitely far. */
export const imagesIn = (things: readonly Thing[], light: Light): Formed[] => [
  ...imagesOfSources(things, light),
  ...light.images.flatMap(({ tip, image, times, ...rest }) =>
    tip && image !== null
      ? [{ ...rest, at: tip, image, times: times ?? 0 }]
      : [],
  ),
];

const angleOf = ({ from, to }: Piece) =>
  (Math.atan2(from[1] - to[1], to[0] - from[0]) * 180) / Math.PI;
/** The first way of a source's light, and the brightest one at the end. */
const waysOf = ({ pieces }: Light, source: string) => {
  const own = pieces.filter((piece) => piece.source === source);
  const last = own
    .filter(({ ends }) => ends)
    .reduce<Piece | null>(
      (best, piece) =>
        best && best.intensity >= piece.intensity ? best : piece,
      null,
    );
  return own.length && last ? [own[0], last] : null;
};
/** Degrees, up from the right. */
export const leavesAt = (light: Light, source: string) => {
  const ways = waysOf(light, source);
  return ways ? angleOf(ways[1]) : 0;
};
/** By how many degrees its way was turned, 0 to 180. */
export const turnedBy = (light: Light, source: string) => {
  const ways = waysOf(light, source);
  if (!ways) {
    return 0;
  }
  const by = Math.abs(angleOf(ways[1]) - angleOf(ways[0])) % 360;
  return by > 180 ? 360 - by : by;
};
/** How much light comes to a screen; each source sends out its intensity. */
export const receivedBy = (light: Light, screen: string) =>
  (light.arrivals.get(screen) ?? []).reduce(
    (sum, { intensity }) => sum + intensity,
    0,
  );

/** For agents and tests: the numbers, without every ray. */
export const tellLight = (things: readonly Thing[], light: Light) => ({
  rays: light.pieces.length,
  ...(light.isCut && { incomplete: true as const }),
  lost: light.absorbed,
  sources: things
    .filter(({ optics }) => optics.is === "source")
    .map(({ id }) => ({
      id,
      leavesAt: leavesAt(light, id),
      turnedBy: turnedBy(light, id),
    })),
  ...(things.some(({ open }) => open) && {
    openGlass: things.flatMap(({ id, open }) =>
      (open ?? []).map(([x, y]) => ({ id, x, y })),
    ),
  }),
  ...(light.images.length && {
    objects: light.images.map(({ tip, foot, image, isReal, ...rest }) => ({
      ...rest,
      ...(tip ? { tip, foot, real: isReal, image } : { infinite: true }),
    })),
  }),
  images: imagesOfSources(things, light).map(
    ({ source, through, at: [x, y], isReal, object, image, times, blur }) => ({
      ...{ source, through, x, y, real: isReal },
      ...{ objectDistance: object, imageDistance: image },
      ...{ magnification: times, blur },
    }),
  ),
  ...(light.meetings.length && {
    meetings: light.meetings.map(({ at: [x, y], normal: _, ...rest }) => ({
      ...{ x, y, ...rest },
    })),
  }),
  screens: [...light.arrivals.keys()].map((id) => ({
    id,
    received: receivedBy(light, id),
  })),
});
