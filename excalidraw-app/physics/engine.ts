/**
 * The laws of motion, by Planck. Nothing outside of this file knows of it:
 * another engine could take its place.
 */
import {
  Chain,
  Circle,
  DistanceJoint,
  MouseJoint,
  Polygon,
  RevoluteJoint,
  Settings,
  Vec2,
  World,
} from "../pages/planck";

import type { Link, Scene, XY } from "./scene";

/** units of the drawing in a metre */
export const METRE = 100;
export const GRAVITY = 9.81;
/** a frame of 1/60 s in 16 parts: fewer lose the energy of a swing */
const STEP = 1 / 960;
/** more things than this get half of them, to keep up */
const MANY = 12;
/** after a pause of the browser it goes on where it was */
const LONGEST = 0.05;
/** newtons for each metre that a spring is pulled */
export const STIFFNESS = 20;
/** points of the ground lie farther apart than this, in metres */
const APART = 0.06;
/** what hangs hits like steel balls, what is loose like wood */
const HANGING = 1;
const LOOSE = 0.4;
const FRICTION = 0.5;
/**
 * Balls that hang side by side don't quite touch: one hit after the other
 * goes through to the last, all at once would push each a little.
 */
const GAP = 0.985;

// slow hits bounce too: the last swings of Newton's cradle
Settings.velocityThreshold = 0.1;
// what lies on something lies on it, not a pixel above
Settings.linearSlop = 0.001;

/** As a canvas takes it: from where something was drawn to where it is. */
export type Matrix = readonly [number, number, number, number, number, number];

export type Motion = {
  /** what moves as one, in the order it was drawn */
  readonly parts: readonly { ids: readonly string[]; matrix(): Matrix }[];
  readonly bodies: readonly { ids: readonly string[]; at(): XY; speed(): XY }[];
  advance(seconds: number): void;
  /** Takes what is there, or within `miss` of it, and tells which body. */
  grab(point: XY, miss: number): number | null;
  pull(point: XY): void;
  release(): void;
  reset(): void;
};

type PlanckBody = ReturnType<World["createBody"]>;

const toWorld = ([x, y]: XY) => new Vec2(x / METRE, y / METRE);
const toDrawing = ({ x, y }: { x: number; y: number }): XY => [
  x * METRE,
  y * METRE,
];

const build = ({ bodies, links, grounds }: Scene) => {
  const world = new World({ gravity: new Vec2(0, GRAVITY), allowSleep: false });
  const ground = world.createBody();
  for (const { points, closed, rules } of grounds) {
    const line: Vec2[] = [];
    for (const point of points) {
      const next = toWorld(point);
      if (!line.length || Vec2.distance(line[line.length - 1], next) > APART) {
        line.push(next);
      }
    }
    if (closed && Vec2.distance(line[0], line[line.length - 1]) <= APART) {
      line.pop();
    }
    if (line.length > 1) {
      ground.createFixture(new Chain(line, closed && line.length > 2), {
        friction: rules.friction ?? FRICTION,
        restitution: rules.bounce ?? 0,
      });
    }
  }

  const hanging = new Set(
    links
      .filter(({ type }) => type === "rod")
      .flatMap(({ from, to }) => [from.body, to.body]),
  );
  const made = bodies.map(({ middle, radius, corners, rules }, i) => {
    const body = world.createDynamicBody({
      position: toWorld(middle),
      gravityScale: (rules.gravity ?? GRAVITY) / GRAVITY,
    });
    body.createFixture(
      radius === null
        ? new Polygon(corners.map(toWorld))
        : new Circle((radius * (hanging.has(i) ? GAP : 1)) / METRE),
      {
        // as heavy as it was drawn
        density:
          (rules.weight ?? 1) *
          (radius !== null && hanging.has(i) ? 1 / GAP ** 2 : 1),
        friction: rules.friction ?? FRICTION,
        restitution: rules.bounce ?? (hanging.has(i) ? HANGING : LOOSE),
      },
    );
    return body;
  });
  const bodyAt = (index: number | null) =>
    index === null ? ground : made[index];

  // a rod turns with what hangs on it: from the fixed ends on, each holds the
  // next. One that closes a ring holds two that have a rod already.
  const carriers = new Map<Link, PlanckBody>();
  const held = new Set<number>();
  const rods = new Set(links.filter(({ type }) => type === "rod"));
  const hang = (link: Link, below: number, top: Link["from"]) => {
    rods.delete(link);
    held.add(below);
    carriers.set(link, made[below]);
    world.createJoint(
      new RevoluteJoint({}, bodyAt(top.body), made[below], toWorld(top.at)),
    );
  };
  while (rods.size) {
    let found = false;
    for (const link of rods) {
      for (const [top, end] of [
        [link.from, link.to],
        [link.to, link.from],
      ]) {
        if (
          end.body !== null &&
          !held.has(end.body) &&
          (top.body === null || held.has(top.body))
        ) {
          hang(link, end.body, top);
          found = true;
          break;
        }
      }
    }
    if (!found) {
      const loose = [...rods].find(
        ({ from, to }) =>
          (from.body !== null && !held.has(from.body)) ||
          (to.body !== null && !held.has(to.body)),
      );
      if (!loose) {
        break;
      }
      // nothing holds these: one of them holds the others
      held.add((loose.from.body ?? loose.to.body)!);
    }
  }

  /** The two ends of what isn't carried, where they are now. */
  const ends = new Map<Link, () => [XY, XY]>();
  for (const link of links) {
    if (carriers.has(link)) {
      continue;
    }
    const spring = link.type === "spring";
    const [a, b] = [bodyAt(link.from.body), bodyAt(link.to.body)];
    // a spring pulls at the middle, so that it doesn't turn what it holds
    const [from, to] = [link.from, link.to].map(({ at, body }) =>
      spring && body !== null ? made[body].getPosition().clone() : toWorld(at),
    );
    // what stays has no mass here
    const inverse = [a, b]
      .map((body) => body.getMass())
      .reduce((sum, mass) => sum + (mass && 1 / mass), 0);
    world.createJoint(
      new DistanceJoint(
        spring
          ? {
              frequencyHz:
                Math.sqrt((link.rules.stiffness ?? STIFFNESS) * inverse) /
                (2 * Math.PI),
              dampingRatio: 0,
              collideConnected: true,
            }
          : {},
        a,
        b,
        from,
        to,
      ),
    );
    const [localA, localB] = [
      a.getLocalPoint(toWorld(link.from.at)),
      b.getLocalPoint(toWorld(link.to.at)),
    ];
    ends.set(link, () => [
      toDrawing(a.getWorldPoint(localA)),
      toDrawing(b.getWorldPoint(localB)),
    ]);
  }
  return { world, ground, made, carriers, ends };
};

/** Turned and moved with a body. */
const withBody = (body: PlanckBody, [x, y]: XY): Matrix => {
  const angle = body.getAngle();
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const [nowX, nowY] = toDrawing(body.getPosition());
  return [
    cos,
    sin,
    -sin,
    cos,
    nowX - cos * x + sin * y,
    nowY - sin * x - cos * y,
  ];
};

/** Turned and stretched from one pair of ends to another. */
const stretched = (a: XY, b: XY, nowA: XY, nowB: XY): Matrix => {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  // along it becomes the new way from end to end, across stays as wide
  const [vx, vy] = [(nowB[0] - nowA[0]) / long, (nowB[1] - nowA[1]) / long];
  const now = Math.hypot(vx, vy) || 1;
  const [wx, wy] = [-vy / now, vx / now];
  const [m11, m12, m21, m22] = [
    vx * ux - wx * uy,
    vy * ux - wy * uy,
    vx * uy + wx * ux,
    vy * uy + wy * ux,
  ];
  return [
    m11,
    m12,
    m21,
    m22,
    nowA[0] - m11 * a[0] - m21 * a[1],
    nowA[1] - m12 * a[0] - m22 * a[1],
  ];
};

export const createMotion = (scene: Scene): Motion => {
  let now = build(scene);
  const step = scene.bodies.length > MANY ? 2 * STEP : STEP;
  let rest = 0;
  let pulling: MouseJoint | null = null;

  const release = () => {
    if (pulling) {
      now.world.destroyJoint(pulling);
      pulling = null;
    }
  };
  return {
    parts: [
      ...scene.bodies.map(({ ids, middle }, i) => ({
        ids,
        matrix: () => withBody(now.made[i], middle),
      })),
      ...scene.links.map((link) => ({
        ids: [link.id],
        matrix: () => {
          const carrier = now.carriers.get(link);
          return carrier
            ? withBody(carrier, scene.bodies[now.made.indexOf(carrier)].middle)
            : stretched(link.from.at, link.to.at, ...now.ends.get(link)!());
        },
      })),
    ],
    bodies: scene.bodies.map(({ ids }, i) => ({
      ids,
      at: () => toDrawing(now.made[i].getPosition()),
      speed: () => toDrawing(now.made[i].getLinearVelocity()),
    })),
    advance: (seconds) => {
      rest += Math.min(LONGEST, seconds);
      while (rest >= step) {
        now.world.step(step, 4, 1);
        rest -= step;
      }
    },
    grab: (point, miss) => {
      release();
      const at = toWorld(point);
      const near = [0, 0.5, 1].flatMap((part) =>
        Array.from({ length: part ? 8 : 1 }, (_, i) => {
          const angle = (i / 8) * 2 * Math.PI;
          const far = (part * miss) / METRE;
          return new Vec2(
            at.x + far * Math.cos(angle),
            at.y + far * Math.sin(angle),
          );
        }),
      );
      for (const spot of near) {
        const index = now.made.findIndex((candidate) =>
          candidate.getFixtureList()!.testPoint(spot),
        );
        if (index >= 0) {
          const body = now.made[index];
          pulling = new MouseJoint(
            {
              maxForce: 400 * body.getMass(),
              frequencyHz: 6,
              dampingRatio: 1,
            },
            now.ground,
            body,
            spot,
          );
          now.world.createJoint(pulling);
          return index;
        }
      }
      return null;
    },
    pull: (point) => pulling?.setTarget(toWorld(point)),
    release,
    reset: () => {
      release();
      now = build(scene);
      rest = 0;
    },
  };
};
