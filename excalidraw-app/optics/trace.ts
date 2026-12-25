/**
 * Follows light through what was drawn. Geometry decides everything: rays
 * are straight between edges, a mirror gives them back at the same angle,
 * glass bends them by Snell's law and gives back the share that Fresnel's
 * equations say, for light that isn't polarized. An ideal thin lens is a
 * model of its own (y' = y − h/f) and is told apart from curved glass.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readMatter } from "../matter/model";

import { joinedOf } from "./joined";
import { amountOf, readOptics, shines } from "./model";
import { objectsIn } from "./objects";
import { moved, pathOf, pointsOf, surfaceOf } from "./surfaces";

import type { Optics } from "./model";
import type { Mark, Shown } from "./objects";
import type { Hit, Matrix, Surface, XY } from "./surfaces";

/** what is weaker is let go */
const FAINTEST = 0.004;
const MOST_TURNS = 300;
const MOST_PIECES = 6000;
/** of a ray that tells: how often, and how strong it has to be still */
const MOST_MEETINGS = 12;
const TELLS_FROM = 0.2;
/** an edge that light has just left isn't met again at once */
const SKIN = 1e-6;
/** hits as near to each other are of edges that touch */
const TOUCHING = 1e-5;
/** white light is as many colors, from red to violet, in nm */
export const COLORS = [660, 620, 595, 575, 545, 510, 480, 450, 420] as const;
/** the lines of Fraunhofer that the index and Abbe's number are for */
const [D, F, C] = [587.6, 486.1, 656.3];

export type Thing = {
  id: string;
  optics: Optics;
  surface: Surface;
  points: readonly XY[];
  /** it makes room for what is solid, whichever was drawn first */
  flows?: boolean;
  /** glass drawn as lines: the ends that meet no other, and where its edge
   * crosses itself */
  open?: XY[];
};
/** One straight way of light. */
export type Piece = {
  from: XY;
  to: XY;
  intensity: number;
  /** nm; 0 is white */
  wavelength: number;
  source: string;
  /** it is the first after this one, if that is a lens or a mirror */
  after: string | null;
  /** of an object: which of its rays, what that has left behind, and whether
   * it is of its foot */
  ray?: number;
  passed?: readonly string[];
  isOfFoot?: boolean;
  /** it went on out of sight */
  isLast: boolean;
  /** nothing goes on from here: out of sight, or in a wall or screen */
  ends: boolean;
};
export type Arrival = {
  /** where on the screen, 0 to 1 from its first point */
  along: number;
  at: XY;
  intensity: number;
  wavelength: number;
  source: string;
};
/** Where the middle ray of a source met an edge, in degrees from its normal. */
export type Meeting = {
  source: string;
  thing: string;
  at: XY;
  /** toward where the light came from */
  normal: XY;
  comes: number;
  /** null: nothing comes back, or goes on */
  returns: number | null;
  goesOn: number | null;
  /** the refractive indices before and behind it */
  from: number;
  into: number;
};
export type Light = {
  pieces: Piece[];
  /** of the sources that tell */
  meetings: Meeting[];
  /** by screen */
  arrivals: Map<string, Arrival[]>;
  /** some of it was left out: there was too much */
  isCut: boolean;
  /** what is made of objects, and what a book draws for it */
  marks: Mark[];
  images: Shown[];
  /** the share of all light that got lost in glass, mirrors and walls */
  absorbed: number;
};

/** By Cauchy: n = a + b/λ². */
export const indexAt = (optics: Optics, wavelength: number) => {
  const index = amountOf(optics, "index");
  const abbe = amountOf(optics, "abbe");
  if (!abbe || !wavelength) {
    return index;
  }
  const b = (index - 1) / abbe / (F ** -2 - C ** -2);
  return Math.max(1, index + b * (wavelength ** -2 - D ** -2));
};

export const thingsOf = (
  elements: readonly ExcalidrawElement[],
  matrixOf: (id: string) => Matrix | undefined = () => undefined,
  opticsOf: (element: ExcalidrawElement) => Optics | null = readOptics,
): Thing[] => {
  const things = elements.flatMap((element) => {
    const optics = element.isDeleted ? null : opticsOf(element);
    if (!optics) {
      return [];
    }
    const matrix = matrixOf(element.id) ?? ([1, 0, 0, 1, 0, 0] as const);
    if (optics.is === "lens") {
      const points = lensPoints(element, matrix);
      return { id: element.id, optics, surface: pathOf(points, false), points };
    }
    if (optics.is === "object" && !("points" in element)) {
      // it stands on its lower edge
      const { x, y, width, height, angle } = element;
      const [dx, dy] = [Math.sin(angle), -Math.cos(angle)];
      const points = [-0.5, 0.5].map((by) =>
        moved(matrix, [
          x + width / 2 + dx * by * height,
          y + height / 2 + dy * by * height,
        ]),
      );
      return { id: element.id, optics, surface: pathOf(points, false), points };
    }
    const flows = (readMatter(element)?.state ?? "solid") !== "solid";
    return {
      id: element.id,
      optics,
      surface: surfaceOf(element, matrix),
      points: sourcePoints(element, matrix),
      ...(flows && { flows }),
    };
  });
  // lines of one group may be the edge of one glass
  const lines = things.filter(
    ({ optics, surface }) => optics.is === "glass" && !surface.holds,
  );
  if (!lines.length) {
    return things;
  }
  const byId = new Map(elements.map((element) => [element.id, element]));
  const { joined, inner, open } = joinedOf(
    lines.map(({ id, surface, points }) => ({
      ...{ element: byId.get(id)!, surface, points },
    })),
  );
  const gone = new Set(
    [...joined.flatMap(({ members }) => members.slice(1)), ...inner].map(
      ({ id }) => id,
    ),
  );
  const whole = new Map(joined.map((one) => [one.members[0].id, one]));
  return things
    .filter(({ id }) => !gone.has(id))
    .map((thing) => {
      const one = whole.get(thing.id);
      const ends =
        one || !lines.includes(thing)
          ? []
          : open.filter((end) =>
              [thing.points[0], thing.points[thing.points.length - 1]].includes(
                end,
              ),
            );
      return one
        ? {
            ...{ ...thing, surface: one.surface, points: one.points },
            ...(one.crossings.length && { open: one.crossings }),
          }
        : ends.length
        ? { ...thing, open: ends }
        : thing;
    });
};

/** An ideal lens is flat: from end to end, or the longer way of a shape. */
const lensPoints = (element: ExcalidrawElement, matrix: Matrix): XY[] => {
  if ("points" in element) {
    const points = pointsOf(element, matrix);
    return [points[0], points[points.length - 1]];
  }
  const { x, y, width, height, angle } = element;
  const isTall = height >= width;
  const half = (isTall ? height : width) / 2;
  const turned = angle + (isTall ? Math.PI / 2 : 0);
  const [dx, dy] = [Math.cos(turned) * half, Math.sin(turned) * half];
  const middle = [x + width / 2, y + height / 2];
  return [-1, 1].map((side) =>
    moved(matrix, [middle[0] + side * dx, middle[1] + side * dy]),
  );
};

/** A line shines from its end on; other shapes from the middle. */
const sourcePoints = (element: ExcalidrawElement, matrix: Matrix): XY[] => {
  if ("points" in element) {
    return pointsOf(element, matrix);
  }
  const { x, y, width, height, angle } = element;
  const middle: XY = [x + width / 2, y + height / 2];
  const reach = element.type === "ellipse" ? 1 : width / 2;
  return [
    moved(matrix, middle),
    moved(matrix, [
      middle[0] + Math.cos(angle) * reach,
      middle[1] + Math.sin(angle) * reach,
    ]),
  ].slice(0, 2);
};

type Ray = {
  from: XY;
  way: XY;
  intensity: number;
  wavelength: number;
  source: string;
  inside: ReadonlySet<Thing>;
  after: string | null;
  turns: number;
  ray?: number;
  passed?: readonly string[];
  isOfFoot?: boolean;
};
/** One that is asked for: of each edge it follows only the most light. */
export type OwnRay = Pick<Ray, "from" | "way" | "wavelength" | "isOfFoot">;

/** The rays a source sends out. */
export const raysOf = ({
  id,
  optics,
  points,
}: Thing): Omit<Ray, "inside">[] => {
  const count = Math.round(amountOf(optics, "rays"));
  const [spread, beam] = [amountOf(optics, "spread"), amountOf(optics, "beam")];
  const last = points[points.length - 1];
  // where it aims at its end, not where the hand trembled
  const before =
    points
      .slice(0, -1)
      .reverse()
      .find(
        (point) => Math.hypot(last[0] - point[0], last[1] - point[1]) > 8,
      ) ?? points[0];
  const aim =
    Math.atan2(last[1] - before[1], last[0] - before[0]) -
    (amountOf(optics, "aim") * Math.PI) / 180;
  const around = spread >= 360;
  return Array.from({ length: count }, (_, i) => {
    // −½ to ½ across the beam
    const part = around ? i / count : count === 1 ? 0 : i / (count - 1) - 0.5;
    const angle = aim + (part * spread * Math.PI) / 180;
    const off = around ? 0 : part * beam;
    return {
      from: [
        last[0] - Math.sin(aim) * off,
        last[1] + Math.cos(aim) * off,
      ] as XY,
      way: [Math.cos(angle), Math.sin(angle)] as XY,
      intensity: amountOf(optics, "intensity") / count,
      wavelength: amountOf(optics, "wavelength"),
      ...{ source: id, after: null, turns: 0 },
    };
  });
};

const dot = (a: XY, b: XY) => a[0] * b[0] + a[1] * b[1];
const degrees = (cosine: number) =>
  (Math.acos(Math.min(1, cosine)) * 180) / Math.PI;
const YELLOW = 575;

export const trace = (
  things: readonly Thing[],
  /** how far light goes that meets nothing, in units */
  reach = 5000,
  /** these instead of what sources send out */
  own?: readonly OwnRay[],
): Light => {
  const sources = things.filter(
    ({ optics }) => optics.is === "source" && amountOf(optics, "on") >= 0.5,
  );
  const met = things.filter(({ optics }) => !shines(optics));
  const glasses = met
    .filter(({ optics, surface }) => optics.is === "glass" && surface.holds)
    .sort((a, b) => Number(!a.flows) - Number(!b.flows));
  const pieces: Piece[] = [];
  const meetings: Meeting[] = [];
  const arrivals = new Map<string, Arrival[]>(
    met
      .filter(({ optics }) => optics.is === "screen")
      .map(({ id }) => [id, []]),
  );
  const all = sources.reduce(
    (sum, { optics }) => sum + amountOf(optics, "intensity"),
    0,
  );
  /** in an object, as the ways of a ray add to it from within a loop */
  const sum = { lost: 0 };
  let isCut = false;

  /** What light is in: what is solid, and of those the one drawn last. */
  const topOf = (inside: ReadonlySet<Thing>) =>
    glasses.filter((one) => inside.has(one)).pop() ?? null;

  const follow = (first: Ray, tells: boolean) => {
    const rays = [first];
    let told = 0;
    /** of a white ray that parted, its yellow tells */
    const meet = (
      { intensity, wavelength, source }: Ray,
      thing: Thing,
      at: XY,
      { normal }: Hit,
      way: XY,
      rest: Pick<Meeting, "from" | "into"> & {
        back?: boolean;
        on?: number;
      },
    ) => {
      if (
        !tells ||
        told >= MOST_MEETINGS ||
        intensity <
          TELLS_FROM *
            first.intensity *
            (wavelength === YELLOW && !first.wavelength
              ? 1 / COLORS.length
              : 1) ||
        (wavelength !== first.wavelength && wavelength !== YELLOW)
      ) {
        return;
      }
      told++;
      const straight = dot(way, normal);
      const comes = degrees(Math.abs(straight));
      const toward = straight > 0 ? -1 : 1;
      meetings.push({
        ...{ source, thing: thing.id, at, comes },
        normal: [normal[0] * toward, normal[1] * toward],
        returns: rest.back ? comes : null,
        goesOn: rest.on === undefined ? null : degrees(rest.on),
        ...{ from: rest.from, into: rest.into },
      });
    };
    while (rays.length) {
      const ray = rays.pop()!;
      const { from, way, wavelength, source, inside, after, turns } = ray;
      if (pieces.length >= MOST_PIECES || turns > MOST_TURNS) {
        isCut = true;
        sum.lost += ray.intensity;
        continue;
      }
      let best: { thing: Thing; hit: Hit } | null = null;
      const hits: { thing: Thing; hit: Hit }[] = [];
      for (const thing of met) {
        const hit = thing.surface.hit(from, way, SKIN);
        if (hit && hit.far < reach) {
          hits.push({ thing, hit });
          if (!best || hit.far < best.hit.far) {
            best = { thing, hit };
          }
        }
      }
      const far = best ? best.hit.far : reach;
      const at: XY = [from[0] + way[0] * far, from[1] + way[1] * far];
      const medium = topOf(inside);
      const left =
        (1 - (medium ? amountOf(medium.optics, "absorbs") : 0)) ** (far / 100);
      const intensity = ray.intensity * left;
      sum.lost += ray.intensity - intensity;
      const { passed, ray: number, isOfFoot } = ray;
      const own = passed && { passed, ray: number, isOfFoot };
      const next = {
        ...{ from: at, wavelength, source, inside, turns: turns + 1 },
        ...own,
      };
      /** it leaves this one behind */
      const past = passed && { passed: [...passed, best?.thing.id ?? ""] };
      const piece: Piece = {
        ...{ from, to: at, intensity: ray.intensity, wavelength, source },
        ...{ after, isLast: !best, ...own },
        ends: !best || ["wall", "screen"].includes(best.thing.optics.is),
      };

      if (
        !wavelength &&
        best?.thing.optics.is === "glass" &&
        amountOf(best.thing.optics, "abbe")
      ) {
        // from here on each color goes its own way
        pieces.push(piece);
        for (const color of COLORS) {
          rays.push({
            ...{ ...ray, wavelength: color, turns: turns + 1 },
            intensity: intensity / COLORS.length,
            // just before the edge, which it meets anew
            from: [at[0] - way[0] * 1e-3, at[1] - way[1] * 1e-3],
          });
        }
        continue;
      }
      pieces.push(piece);
      if (!best) {
        continue;
      }
      const { thing, hit } = best;
      const go = (ray: Pick<Ray, "way" | "intensity"> & Partial<Ray>) => {
        if (ray.intensity >= FAINTEST * first.intensity) {
          rays.push({ ...next, after: null, ...ray });
        } else {
          sum.lost += ray.intensity;
        }
      };
      const { normal } = hit;
      const straight = dot(way, normal);
      const back: XY = [
        way[0] - 2 * straight * normal[0],
        way[1] - 2 * straight * normal[1],
      ];
      switch (thing.optics.is) {
        case "mirror": {
          const side = Math.round(amountOf(thing.optics, "side"));
          if (side && straight * hit.side * side > 0) {
            // its back is dark
            sum.lost += intensity;
            break;
          }
          const share = amountOf(thing.optics, "reflects");
          const passes = (1 - share) * amountOf(thing.optics, "passes");
          sum.lost += intensity * (1 - share - passes);
          const index = medium ? indexAt(medium.optics, wavelength) : 1;
          meet(ray, thing, at, hit, way, {
            ...{ from: index, into: index, back: share > 0 },
            ...(passes > 0 && { on: Math.abs(straight) }),
          });
          if (passes && (!passed || passes > share)) {
            go({ way, intensity: intensity * passes });
          }
          if (!passed || passes <= share) {
            const rest = { intensity: intensity * share, after: thing.id };
            go({ way: back, ...rest, ...past });
          }
          break;
        }
        case "lens": {
          const { points } = thing;
          const [a, b] = [points[0], points[points.length - 1]];
          const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const up: XY = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
          // the axis goes the way the light does
          const sign = way[0] * up[1] - way[1] * up[0] < 0 ? -1 : 1;
          const axis: XY = [up[1] * sign, -up[0] * sign];
          const height =
            (at[0] - (a[0] + b[0]) / 2) * up[0] +
            (at[1] - (a[1] + b[1]) / 2) * up[1];
          const slope =
            dot(way, up) / dot(way, axis) -
            height / (amountOf(thing.optics, "focal") || Infinity);
          const size = Math.hypot(1, slope);
          go({
            ...{ intensity, after: thing.id, ...past },
            way: [
              (axis[0] + up[0] * slope) / size,
              (axis[1] + up[1] * slope) / size,
            ],
          });
          break;
        }
        case "glass": {
          if (!thing.surface.holds) {
            // a line has no inside
            go({ way, intensity });
            break;
          }
          // edges that touch are one: what is left and entered at once
          const then = new Set(inside);
          for (const other of hits) {
            if (
              other.thing.optics.is === "glass" &&
              other.thing.surface.holds &&
              other.hit.far - far < TOUCHING
            ) {
              if (dot(way, other.hit.normal) < 0) {
                then.add(other.thing);
              } else {
                then.delete(other.thing);
              }
            }
          }
          const now = topOf(then);
          const n1 = medium ? indexAt(medium.optics, wavelength) : 1;
          const n2 = now ? indexAt(now.optics, wavelength) : 1;
          const toward = straight < 0 ? 1 : -1;
          const cos1 = Math.abs(straight);
          const ratio = n1 / n2;
          const sin2 = ratio * ratio * (1 - cos1 * cos1);
          if (n1 !== n2) {
            meet(ray, thing, at, hit, way, {
              ...{ from: n1, into: n2, back: sin2 >= 1 },
              ...(sin2 < 1 && { on: Math.sqrt(1 - sin2) }),
            });
          }
          if (sin2 >= 1) {
            go({ way: back, intensity });
            break;
          }
          const cos2 = Math.sqrt(1 - sin2);
          const across = (n1 * cos1 - n2 * cos2) / (n1 * cos1 + n2 * cos2);
          const upright = (n1 * cos2 - n2 * cos1) / (n1 * cos2 + n2 * cos1);
          const share = (across ** 2 + upright ** 2) / 2;
          const bend = (ratio * cos1 - cos2) * toward;
          // the last is followed first: the bright one, should there be too much
          if (!passed) {
            go({ way: back, intensity: intensity * share });
          }
          go({
            ...(inside.has(thing) && !then.has(thing) && past),
            intensity: intensity * (1 - share),
            inside: then,
            // the next edge may be as near as that
            from: [
              at[0] + way[0] * TOUCHING * 2,
              at[1] + way[1] * TOUCHING * 2,
            ],
            way: [
              ratio * way[0] + bend * normal[0],
              ratio * way[1] + bend * normal[1],
            ],
          });
          break;
        }
        case "screen":
          arrivals.get(thing.id)!.push({
            ...{ at, along: hit.along, intensity, wavelength, source },
          });
          break;
        default:
          sum.lost += intensity;
      }
    }
  };
  if (own) {
    own.forEach(({ from, way, wavelength, isOfFoot }, ray) =>
      follow(
        {
          ...{ from, way, wavelength, isOfFoot, ray, passed: [] },
          ...{ intensity: 1, source: "", after: null, turns: 0 },
          inside: new Set(
            glasses.filter(({ surface }) => surface.holds!(from)),
          ),
        },
        false,
      ),
    );
    return { ...{ pieces, meetings, arrivals, isCut }, ...NOTHING };
  }
  for (const source of sources) {
    const rays = raysOf(source);
    const tells = amountOf(source.optics, "tells") >= 0.5;
    rays.forEach((ray, i) =>
      follow(
        {
          ...ray,
          inside: new Set(
            glasses.filter(({ surface }) => surface.holds!(ray.from)),
          ),
        },
        tells && i === Math.floor(rays.length / 2),
      ),
    );
  }
  const {
    marks,
    images,
    pieces: seen,
  } = objectsIn(things, {
    trace: (some, rays) => trace(some, reach, rays),
    meet: meetingOf,
  });
  pieces.push(...seen);
  return {
    ...{ pieces, meetings, arrivals, isCut, marks, images },
    absorbed: all ? sum.lost / all : 0,
  };
};
const NOTHING = { marks: [], images: [], absorbed: 0 };

export type Image = {
  at: XY;
  /** light really comes together there: a screen would show it */
  isReal: boolean;
  /** how far the rays miss that place, on average, in units */
  blur: number;
};

/** Where the light of a source that came through a thing meets again. */
export const imageOf = (
  light: Light,
  source: string,
  through: string,
): Image | null =>
  meetingOf(
    light.pieces.filter(
      (piece) => piece.source === source && piece.after === through,
    ),
  );

const meetingOf = (pieces: readonly Piece[]): Image | null => {
  const rays = pieces.map(({ from, to }) => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    return {
      from,
      way: [(to[0] - from[0]) / long, (to[1] - from[1]) / long] as XY,
    };
  });
  if (rays.length < 2) {
    return null;
  }
  // the point that is nearest to all of them, by least squares
  let [xx, xy, yy, x, y] = [0, 0, 0, 0, 0];
  for (const { from, way } of rays) {
    const [a, b, c] = [1 - way[0] ** 2, -way[0] * way[1], 1 - way[1] ** 2];
    xx += a;
    xy += b;
    yy += c;
    x += a * from[0] + b * from[1];
    y += b * from[0] + c * from[1];
  }
  const all = xx * yy - xy * xy;
  if (all < 1e-9 * rays.length ** 2) {
    // side by side: it is infinitely far away
    return null;
  }
  const at: XY = [(yy * x - xy * y) / all, (xx * y - xy * x) / all];
  const ahead = rays.reduce(
    (sum, { from, way }) => sum + dot([at[0] - from[0], at[1] - from[1]], way),
    0,
  );
  const blur =
    rays.reduce((sum, { from, way }) => {
      const [dx, dy] = [at[0] - from[0], at[1] - from[1]];
      return sum + Math.abs(dx * way[1] - dy * way[0]);
    }, 0) / rays.length;
  return { at, isReal: ahead > 0, blur };
};
