/**
 * An arrow as an object, as in a book: what lenses, mirrors and glass make of
 * it. Its image is where a narrow bundle of light from it meets again after
 * each of them, by the same laws as all light. Which rays are shown is another
 * matter and changes nothing, and none of this light counts on a screen.
 */
import { amountOf } from "./model";
import { alongArc, circleOf } from "./surfaces";

import type { XY } from "./surfaces";
import type { Image, Light, OwnRay, Piece, Thing } from "./trace";

/** half of the bundle that is measured, as a share of half the opening */
const NARROW = 0.05;
const WIDER = 0.15;
/** units: whatever is farther away is told as infinitely far */
const ENDLESS = 200_000;
/** as many lenses and mirrors after each other are told */
const MOST_STAGES = 6;
/** nm, for which an index is given */
const YELLOW = 587.6;
export const RAYS = ["hidden", "principal", "marginal", "many"] as const;

/** What a book draws around a lens or mirror. */
export type Mark = {
  thing: string;
  at: XY;
  /** along the axis, with the light of the object */
  way: XY;
  foci: XY[];
  /** of the circle that a mirror is part of */
  center: XY | null;
};
export type Shown = {
  source: string;
  through: string;
  /** null: infinitely far */
  tip: XY | null;
  foot: XY | null;
  isReal: boolean;
  /** units along the axis: the object counts above 0 on the side that light
   * comes from, the image on the side that it goes to */
  object: number;
  image: number | null;
  /** by this one, and by all up to it; below 0 it is upside down */
  times: number | null;
  total: number | null;
  /** how far the light of the whole opening misses the image, on average */
  blur: number;
};
export type Objects = { marks: Mark[]; images: Shown[]; pieces: Piece[] };

type Tools = {
  trace: (things: readonly Thing[], own: readonly OwnRay[]) => Light;
  meet: (pieces: readonly Piece[]) => Image | null;
};

const dot = (a: XY, b: XY) => a[0] * b[0] + a[1] * b[1];
const minus = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]];
const along = (at: XY, way: XY, by: number): XY => [
  at[0] + way[0] * by,
  at[1] + way[1] * by,
];
const unit = (way: XY): XY => {
  const long = Math.hypot(...way) || 1;
  return [way[0] / long, way[1] / long];
};

type Axis = {
  at: XY;
  way: XY;
  up: XY;
  /** how far it reaches from there: up, and along the axis */
  low: number;
  high: number;
  thick: number;
};

/** The edge of a glass, whatever it was drawn as. */
const edgeOf = ({ points, surface }: Thing): readonly XY[] =>
  points.length > 2
    ? points
    : Array.from({ length: 72 }, (_, i): XY[] => {
        const angle = (i / 36) * Math.PI;
        const way: XY = [Math.cos(angle), Math.sin(angle)];
        const hit = surface.hit(points[0], way, 1e-6);
        return hit ? [along(points[0], way, hit.far)] : [];
      }).flat();

const axisOf = (thing: Thing, foot: XY): Axis | null => {
  const isGlass = thing.optics.is === "glass";
  const edge = isGlass ? edgeOf(thing) : alongArc(thing.points, 48);
  if (edge.length < 2) {
    return null;
  }
  const [a, b] = [edge[0], edge[edge.length - 1]];
  let up = unit(minus(b, a));
  let at: XY;
  if (isGlass) {
    // the middle of its edge, and the way in which that is longest
    let [all, x, y, xx, xy, yy] = [0, 0, 0, 0, 0, 0];
    const steps = edge.map((from, i) => {
      const to = edge[(i + 1) % edge.length];
      const long = Math.hypot(...minus(to, from));
      return { long, px: (from[0] + to[0]) / 2, py: (from[1] + to[1]) / 2 };
    });
    for (const { long, px, py } of steps) {
      all += long;
      x += long * px;
      y += long * py;
    }
    at = [x / (all || 1), y / (all || 1)];
    for (const { long, px, py } of steps) {
      xx += long * (px - at[0]) ** 2;
      xy += long * (px - at[0]) * (py - at[1]);
      yy += long * (py - at[1]) ** 2;
    }
    const apart = Math.hypot(xx - yy, 2 * xy);
    if (apart < 0.15 * (xx + yy)) {
      // a ball or a square has none of its own
      const [wx, wy] = unit(minus(at, foot));
      up = [-wy, wx];
    } else {
      const angle = Math.atan2(2 * xy, xx - yy) / 2;
      up = [Math.cos(angle), Math.sin(angle)];
    }
  } else {
    const half = (edge.length - 1) / 2;
    const [one, two] = [edge[Math.floor(half)], edge[Math.ceil(half)]];
    at = [(one[0] + two[0]) / 2, (one[1] + two[1]) / 2];
  }
  const way: XY = [up[1], -up[0]];
  const heights = edge.map((point) => dot(minus(point, at), up));
  const depths = edge.map((point) => dot(minus(point, at), way));
  return {
    ...{ at, way, up },
    low: Math.min(...heights),
    high: Math.max(...heights),
    thick: Math.max(...depths.map(Math.abs)),
  };
};

const FORM = ["lens", "mirror", "glass"];

export const objectsIn = (
  things: readonly Thing[],
  { trace, meet }: Tools,
): Objects => {
  const marks = new Map<string, Mark>();
  const images: Shown[] = [];
  const pieces: Piece[] = [];
  const forming = things.filter(
    ({ optics, surface }) =>
      FORM.includes(optics.is) && (optics.is !== "glass" || surface.holds),
  );

  /** The first way of each ray after just these. */
  const after = (light: Light, passed: string) => {
    const seen = new Set<number>();
    return light.pieces.filter((piece) => {
      const isIt = piece.passed!.join() === passed && !seen.has(piece.ray!);
      if (isIt) {
        seen.add(piece.ray!);
      }
      return isIt;
    });
  };
  const isNear = (image: Image | null, to: XY): image is Image =>
    !!image && Math.hypot(...minus(image.at, to)) < ENDLESS;

  /** Where light that comes along the axis meets, if that is one place. */
  const focusOf = (thing: Thing, axis: Axis, sign: number): XY | null => {
    const { at, up, low, high, thick } = axis;
    const way: XY = [axis.way[0] * sign, axis.way[1] * sign];
    const isGlass = thing.optics.is === "glass";
    const start = along(
      at,
      way,
      -(isGlass ? thick + 2 : 1 + (high - low) / 50),
    );
    // what else bends light doesn't count, but what it stands in does
    const around = things.filter(
      ({ optics, surface }) => optics.is === "glass" && surface.holds?.(at),
    );
    const only = [...new Set([...around, thing])];
    const [near, far] = [NARROW, WIDER].map((share) => {
      const rays = [-1, -0.5, 0.5, 1].map((part): OwnRay => {
        const by = part * share * (part < 0 ? -low : high);
        return { from: along(start, up, by), way, wavelength: YELLOW };
      });
      return meet(after(trace(only, rays), thing.id));
    });
    if (!isNear(near, at) || !isNear(far, at)) {
      return null;
    }
    const away = Math.abs(dot(minus(near.at, at), way));
    const isOne =
      Math.hypot(...minus(near.at, far.at)) < 0.1 * away &&
      Math.abs(dot(minus(near.at, at), up)) < 0.02 * away &&
      near.blur < 0.02 * (high - low);
    return isOne ? near.at : null;
  };

  for (const object of things) {
    if (object.optics.is !== "object") {
      continue;
    }
    const { id, optics, points } = object;
    const [foot, tip] = [points[0], points[points.length - 1]];
    const wavelength = amountOf(optics, "wavelength") || YELLOW;
    const told = new Set<string>();
    const shown: OwnRay[] = [];
    for (const thing of forming) {
      if (thing.surface.holds?.(tip)) {
        continue;
      }
      const axis = axisOf(thing, foot);
      if (!axis) {
        continue;
      }
      const { at, up, low, high } = axis;
      const sign = dot(minus(at, foot), axis.way) < 0 ? -1 : 1;
      const way: XY = [axis.way[0] * sign, axis.way[1] * sign];
      const toward = (from: XY, share: number): OwnRay => ({
        from,
        way: unit(
          minus(along(at, up, share < 0 ? -share * low : share * high), from),
        ),
        wavelength,
      });
      const bundle = (from: XY, share: number) =>
        trace(
          things,
          [-1, -0.5, 0.5, 1].map((part) => toward(from, part * share)),
        );
      const [ofTip, ofFoot, wide] = [
        bundle(tip, NARROW),
        bundle(foot, NARROW),
        bundle(tip, 0.96),
      ];
      const ways = [
        ...new Set(ofTip.pieces.map(({ passed }) => passed!.join())),
      ].filter((passed) => passed);
      const isFirst = (passed: string) =>
        passed.split(",").find((one) => {
          const met = forming.find((other) => other.id === one);
          return !met?.surface.holds?.(tip);
        }) === thing.id;
      if (!ways.some(isFirst)) {
        // something else stands before it
        continue;
      }

      let before: XY | null = tip;
      for (const passed of ways.slice(0, MOST_STAGES)) {
        const own = after(ofTip, passed);
        const through = passed.split(",").pop()!;
        const by = forming.find((one) => one.id === through)!;
        const its: Axis | null =
          by === thing ? axis : axisOf(by, before ?? foot);
        if (own.length < 4 || !its) {
          break;
        }
        const comes = ofTip.pieces.find(
          ({ ray, to }) =>
            ray === own[0].ray && Math.hypot(...minus(to, own[0].from)) < 1e-3,
        );
        const sideOf = ({ from, to }: Piece) =>
          dot(minus(to, from), its.way) < 0 ? -1 : 1;
        const image = meet(own);
        const place: Image | null = isNear(image, its.at) ? image : null;
        const end = meet(after(ofFoot, passed));
        const h = (point: XY) => dot(minus(point, its.at), its.up);
        const d = (point: XY) => dot(minus(point, its.at), its.way);
        const from = before;
        const a = from && -d(from) * (comes ? sideOf(comes) : sign);
        const b = place && d(place.at) * sideOf(own[0]);
        const ratio = (of: XY): number | null =>
          !place ? null : Math.abs(h(of)) > 1e-3 ? h(place.at) / h(of) : null;
        const times: number | null =
          from && (ratio(from) ?? (a && b !== null ? -b / a : null));
        const all = after(wide, passed);
        const previous = images[images.length - 1];
        const total =
          previous?.source === id && passed.includes(",") && told.size
            ? previous.total !== null && times !== null
              ? previous.total * times
              : ratio(tip)
            : times;
        if (!told.has(passed)) {
          told.add(passed);
          images.push({
            ...{ source: id, through, tip: place?.at ?? null },
            foot: isNear(end, its.at) && place ? end.at : null,
            isReal: !!place?.isReal,
            ...{ object: a ?? Infinity, image: b, times, total },
            blur: place ? missed(all, place.at) : 0,
          });
        }
        if (!marks.has(through)) {
          const found = [focusOf(by, its, 1), focusOf(by, its, -1)];
          const foci = found.filter((one): one is XY => !!one);
          const circle = by.optics.is === "mirror" && circleOf(by.points);
          marks.set(through, {
            ...{ thing: through, at: its.at },
            way: [its.way[0] * sign, its.way[1] * sign],
            foci: foci.filter(
              (one, i) =>
                !i ||
                Math.hypot(...minus(one, foci[0])) > (its.high - its.low) / 20,
            ),
            center: circle ? circle.middle : null,
          });
        }
        before = place?.at ?? null;
      }

      // ---- what is shown of its light ----
      const shows = RAYS[Math.round(amountOf(optics, "shows"))];
      const spread = (from: XY, count: number) =>
        Array.from({ length: count }, (_, i) =>
          toward(from, (-1 + (2 * i) / (count - 1)) * 0.96),
        );
      const count = Math.max(3, Math.round(amountOf(optics, "rays")));
      if (shows === "principal") {
        const isMirror = thing.optics.is === "mirror";
        const first = focusOf(thing, axis, isMirror ? sign : -sign);
        shown.push({ from: tip, way, wavelength }, toward(tip, 0));
        const to = first && minus(first, tip);
        if (to && Math.abs(dot(to, way)) > 1e-3 * Math.hypot(...to)) {
          const turn = dot(to, way) < 0 ? -1 : 1;
          const [x, y] = unit(to);
          shown.push({ from: tip, way: [x * turn, y * turn], wavelength });
        }
      } else if (shows !== "hidden") {
        shown.push(...spread(tip, shows === "marginal" ? 3 : count));
      }
      if (shows !== "hidden" && amountOf(optics, "foot") >= 0.5) {
        shown.push(
          ...spread(foot, shows === "many" ? count : 3).map((ray) => ({
            ...ray,
            isOfFoot: true,
          })),
        );
      }
    }
    pieces.push(
      ...trace(things, shown).pieces.map((piece) => ({ ...piece, source: id })),
    );
  }
  return { marks: [...marks.values()], images, pieces };
};

/** How far these ways miss a place, on average. */
const missed = (pieces: readonly Piece[], at: XY) =>
  pieces.reduce((sum, { from, to }) => {
    const way = unit(minus(to, from));
    const [dx, dy] = minus(at, from);
    return sum + Math.abs(dx * way[1] - dy * way[0]);
  }, 0) / (pieces.length || 1);
