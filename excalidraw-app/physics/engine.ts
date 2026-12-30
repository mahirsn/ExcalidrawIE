/**
 * The laws of motion, by Planck. Nothing outside of this file knows of it:
 * another engine could take its place.
 */
import {
  Chain,
  Circle,
  DistanceJoint,
  GearJoint,
  MouseJoint,
  Polygon,
  PulleyJoint,
  RevoluteJoint,
  RopeJoint,
  Settings,
  Vec2,
  World,
} from "../pages/planck";

import { fieldAt, potentialAt } from "../fields/electric";
import { throughField } from "../fields/magnetic";
import {
  halfOf,
  magneticAt,
  onWire,
  polesOf,
  pushes,
  storedIn,
} from "../fields/magnets";

import { createFlow } from "../flow/inScene";

import {
  across,
  cutOut,
  isDented,
  isWithin,
  middleOf,
  roundOutline,
} from "./fluid";
import { between } from "./mutual";
import { DENSITY } from "./materials";
import { DEPTH } from "./rules";
import { createRope, lengthOf, spotAt } from "./rope";
import { METRE, partsOf, reach as reachIn } from "./scene";

import type { LiveCoil } from "../fields/coil";
import type { Magnets, Pole, Wire } from "../fields/magnets";
import type { FlowPlay } from "../flow/inScene";
import type { Same } from "../scenes/same";
import type { Point } from "./fluid";
import type { Rope, Spot, Stops } from "./rope";
import type { Rules } from "./rules";
import type { Link, Scene, XY } from "./scene";

/** units of the drawing in a metre */
export { METRE };
export const GRAVITY = 9.81;
/** a frame of 1/60 s in 16 parts: fewer lose the energy of a swing */
const STEP = 1 / 960;
/** more things than this get half of them, to keep up */
const MANY = 12;
/** after a pause of the browser it goes on where it was */
const LONGEST = 0.05;
/** newtons for each metre that a spring is pulled */
export const STIFFNESS = 20;
/** of a motor nobody said more about, in N·m */
const TORQUE = 100;
/** s in which liquids that run go on */
const FLOWS = 1 / 120;
const NO_MAGNETS: Magnets = { poles: [], wires: [] };
/** points of the ground lie farther apart than this, in metres */
const APART = 0.06;
const CORNERS_APART = 0.002;
/** what hangs hits like steel balls, what is loose like wood */
const HANGING = 1;
const LOOSE = 0.4;
const FRICTION = 0.5;
export const RESISTANCE = 1;
export const CALMING = 1;
/**
 * Balls that hang side by side don't quite touch: one hit after the other
 * goes through to the last, all at once would push each a little.
 */
const GAP = 0.985;
/** cos 15°: ground that turns by less was drawn as a curve, not as a corner */
const CURVED = 0.966;
/** m that a ball may be off it from one piece of a curve to the next */
const HOP = 0.2;
/** slower than this, in m/s, things that touch don't slip */
const STICKS = 0.002;
/**
 * The engine reckons a spring with the speed at the end of a step, which
 * takes a little energy each time. This gives it back.
 */
const LOST = 0.999;

// slow hits bounce too: the last swings of Newton's cradle
Settings.velocityThreshold = 0.1;
// what lies on something lies on it, not a pixel above
Settings.linearSlop = 0.001;

/** As a canvas takes it: from where something was drawn to where it is. */
export type Matrix = readonly [number, number, number, number, number, number];

/** What is known of a body at the end of a step, in SI units, y down. */
export type Reading = {
  mass: number;
  inertia: number;
  at: XY;
  angle: number;
  speed: XY;
  spin: number;
  /** over the last tick */
  acceleration: XY;
  /** what surfaces do to it: straight from them, and along */
  normal: XY;
  friction: XY;
  /** what pulls it down */
  weight: XY;
  /** whether anything touches it */
  touches: boolean;
  /** what fluids push it up with, and how much of it is under: 0 to 1 */
  buoyancy: XY;
  under: number;
  density: number;
  /** by others from afar: N, and its share of the J in that */
  pulled: XY;
  stored: number;
};
/** A zone as it is set just now: m, T out of the page, V/m with y down. */
export type ZoneNow = {
  id: string;
  outline: readonly Point[];
  magnetic: number;
  electric: XY;
  /** T in the page */
  inPage: XY;
};
/** Charges in µC where they are now, in m. */
export type FieldsNow = {
  charges: { ids: readonly string[]; at: XY; charge: number }[];
  zones: ZoneNow[];
  magnets: Magnets;
  /** T in the page, by all there is */
  magneticAt(at: XY): XY;
  /** and by the zones alone */
  zoneAt(at: XY): XY;
};
/** What may change while it moves; anything else needs a new start. */
export type LiveRule =
  | "mass"
  | "weight"
  | "density"
  | "depth"
  | "resistance"
  | "calming"
  | "friction"
  | "staticFriction"
  | "bounce"
  | "gravity"
  | "stiffness"
  | "damping"
  | "drag"
  | "dragSquared"
  | "forceX"
  | "forceY"
  | "torque"
  | "pulls"
  | "charge"
  | "magnetic"
  | "electricX"
  | "electricY"
  | "magneticX"
  | "magneticY"
  | "magnet"
  | "current"
  | "speedX"
  | "speedY"
  | "spin"
  | "hingeFriction"
  | "hingeDamping"
  | "motorSpeed"
  | "motorTorque"
  | "collides";

/** radians and rad/s clockwise, and N·m of its motor or its friction */
export type Pinned = { angle: number; speed: number; torque: number };

export type Motion = {
  /** what moves as one, in the order it was drawn */
  readonly parts: readonly {
    ids: readonly string[];
    matrix(): Matrix;
    /** of a rope that bends: where it is now, instead of the matrix */
    path?(): XY[];
    /** of a rope: where it is fixed to the page */
    nails?: readonly XY[];
  }[];
  readonly bodies: readonly { ids: readonly string[]; at(): XY; speed(): XY }[];
  advance(seconds: number): void;
  /** Goes on by exactly so much, in whole steps: a tick of a scene. */
  tick(seconds: number): void;
  /** `id` is that of an element. Told whether it could be done. */
  change(id: string, rule: LiveRule, value: number | boolean | null): boolean;
  /** which way things fall: radians from straight down, to the right */
  lean(angle: number): void;
  /** Of the body an element is part of. */
  read(id: string): Reading | null;
  /** How long a rod, rope or spring is, in metres, and what pulls in it. */
  readLink(id: string): { length: number; force: number } | null;
  fields(): FieldsNow;
  /** Coils that push magnets from now on, until they are told again. */
  setCoils(coils: readonly LiveCoil[]): void;
  /** At a place in m: V/m with y down, V and T; without the charge of `id`. */
  fieldOver(
    at: XY,
    id?: string,
  ): { electric: XY; potential: number; magnetic: number; inPage: XY };
  /** Of a hinge: how far it turned, how fast it turns, and its torque. */
  readPin(id: string): Pinned | null;
  /** The worst of all links: how far apart what should hold is, in metres. */
  gaps(): number;
  /** Takes a body out of what happens: it stays where it is, for good. */
  stop(id: string): void;
  /** the liquids that run where they can */
  readonly flow: FlowPlay | null;
  /** Nothing in it has become infinite or no number. */
  sound(): boolean;
  /** Takes what is there, or within `miss` of it, and tells which body. */
  grab(point: XY, miss: number): number | null;
  pull(point: XY): void;
  release(): void;
  reset(): void;
  /** How all of it moves just now, */
  hold(): HeldMotion;
  /**
   * which another goes on with that has the same things in it. `drawn`: where
   * a link was drawn that holds what isn't where it began.
   */
  takeOver(
    held: HeldMotion,
    same: Same,
    drawn: ReadonlyMap<string, readonly XY[]>,
  ): void;
};
export type HeldMotion = {
  bodies: ReadonlyMap<
    readonly string[],
    { at: Vec2; angle: number; speed: Vec2; spin: number; active: boolean }
  >;
  /** those that were added on the way: how they lie, and how long they are */
  links: ReadonlyMap<string, { path: XY[]; length: number } | null>;
  ropes: ReadonlyMap<string, ReturnType<Rope["hold"]>>;
  /** s since the liquids went on */
  waited: number;
  flow: ReturnType<FlowPlay["hold"]> | null;
};

type PlanckBody = ReturnType<World["createBody"]>;
type Fixture = NonNullable<ReturnType<PlanckBody["getFixtureList"]>>;
type Contact = NonNullable<ReturnType<World["getContactList"]>>;
/** All parts of a body: one, unless it is a group. */
const fixturesOf = (body: PlanckBody) => {
  const all: Fixture[] = [];
  for (let one = body.getFixtureList(); one; one = one.getNext()) {
    all.push(one);
  }
  return all;
};

const toWorld = ([x, y]: XY) => new Vec2(x / METRE, y / METRE);
const toDrawing = ({ x, y }: { x: number; y: number }): XY => [
  x * METRE,
  y * METRE,
];

type Pushed = { normal: Vec2; friction: Vec2; touches: boolean };

/** Of two surfaces; one that nobody set takes that of the other. */
const mixed = (a: number | undefined, b: number | undefined) =>
  a === undefined ? b ?? FRICTION : b === undefined ? a : Math.sqrt(a * b);

/** kg for each square metre of the drawing */
const weightNow = (density: number | undefined, depth: number, weight = 1) =>
  density === undefined ? weight : density * depth;

const loose = ({ from, to }: Link) => !!(from.free || to.free);

const build = (
  { bodies, links, grounds, fluids, pins = [], gears = [] }: Scene,
  step: number,
  /** these are joined later, where they are by then */
  later: ReadonlySet<Link> = new Set(),
) => {
  const world = new World({ gravity: new Vec2(0, GRAVITY), allowSleep: false });
  const ground = world.createBody();
  const rulesOf = new Map<Fixture, Rules>();
  const groundOf = new Map<string, Fixture>();
  for (const { id, points, closed, rules, shape, round } of grounds) {
    // corners that were drawn all count, however thin that makes it
    const apart = shape && !round ? CORNERS_APART : APART;
    const isFull =
      round &&
      !bodies.some(
        ({ middle: [x, y] }) =>
          Math.hypot(x - round.middle[0], y - round.middle[1]) < round.radius,
      );
    const line: Vec2[] = [];
    for (const point of points) {
      const next = toWorld(point);
      if (!line.length || Vec2.distance(line[line.length - 1], next) > apart) {
        line.push(next);
      }
    }
    if (closed && Vec2.distance(line[0], line[line.length - 1]) <= apart) {
      line.pop();
    }
    if (line.length > 1) {
      const fixture = ground.createFixture(
        isFull
          ? new Circle(toWorld(round.middle), round.radius / METRE)
          : new Chain(line, closed && line.length > 2),
        { friction: FRICTION, restitution: rules.bounce ?? 0 },
      );
      fixture.setSensor(rules.collides === false);
      rulesOf.set(fixture, { ...rules });
      groundOf.set(id, fixture);
    }
  }

  const hanging = new Set(
    links
      .filter(({ type }) => type === "rod")
      .flatMap(({ from, to }) => [from.body, to.body]),
  );
  const areas: number[] = [];
  /** of a group whose parts differ: how heavy each is against the others */
  const heavy = new Map<Fixture, number>();
  /** balls side by side hang a little apart, to hit one after another */
  const isGapped = (i: number) => hanging.has(i) && bodies[i].radius !== null;
  const made = bodies.map((one, i) => {
    const { middle, rules } = one;
    const body = world.createDynamicBody({
      position: toWorld(middle),
      gravityScale: (rules.gravity ?? GRAVITY) / GRAVITY,
      linearVelocity: new Vec2(rules.speedX ?? 0, -(rules.speedY ?? 0)),
      angularVelocity: rules.spin ?? 0,
    });
    // all parts of a group go by the same rules
    const own = { ...rules };
    for (const part of partsOf(one)) {
      const [x, y] = [part.middle[0] - middle[0], part.middle[1] - middle[1]];
      const fixture = body.createFixture(
        part.radius === null
          ? new Polygon(part.corners.map(([a, b]) => toWorld([x + a, y + b])))
          : new Circle(
              toWorld([x, y]),
              (part.radius * (isGapped(i) ? GAP : 1)) / METRE,
            ),
        {
          density: 1,
          friction: FRICTION,
          restitution: rules.bounce ?? (hanging.has(i) ? HANGING : LOOSE),
        },
      );
      fixture.setSensor(rules.collides === false);
      rulesOf.set(fixture, own);
      if (part.heavy !== undefined) {
        heavy.set(fixture, part.heavy);
      }
    }
    areas.push(body.getMass());
    return body;
  });
  const rulesAt = (index: number) =>
    rulesOf.get(made[index].getFixtureList()!)!;
  const weigh = (index: number) => {
    const { mass, weight, depth = DEPTH, ...rules } = rulesAt(index);
    // where there is a fluid, what nobody said more about is of wood
    const density =
      rules.density ??
      (fluids?.length && weight === undefined ? DENSITY.oak : undefined);
    const each =
      mass !== undefined
        ? mass / areas[index]
        : // as heavy as it was drawn
          weightNow(density, depth, weight) *
          (isGapped(index) ? 1 / GAP ** 2 : 1);
    fixturesOf(made[index]).forEach((fixture) =>
      fixture.setDensity(each * (heavy.get(fixture) ?? 1)),
    );
    made[index].resetMassData();
  };
  made.forEach((_, i) => weigh(i));
  const bodyAt = (index: number | null) =>
    index === null ? ground : made[index];

  // a rod turns with what hangs on it: from the fixed ends on, each holds the
  // next. One that closes a ring holds two that have a rod already.
  const carriers = new Map<Link, PlanckBody>();
  const hinges: RevoluteJoint[] = [];
  const held = new Set<number>();
  const rods = new Set(
    links.filter((link) => link.type === "rod" && !later.has(link)),
  );
  const hang = (link: Link, below: number, top: Link["from"]) => {
    rods.delete(link);
    held.add(below);
    carriers.set(link, made[below]);
    const hinge = new RevoluteJoint(
      {},
      bodyAt(top.body),
      made[below],
      toWorld(top.at),
    );
    hinges.push(hinge);
    world.createJoint(hinge);
  };
  // with nothing at its other end, it goes along with what is on it
  for (const link of links) {
    const body = link.from.body ?? link.to.body;
    if (
      link.type !== "rope" &&
      loose(link) &&
      body !== null &&
      !later.has(link)
    ) {
      rods.delete(link);
      carriers.set(link, made[body]);
    }
  }
  while (rods.size) {
    let found = false;
    for (const link of rods) {
      for (const [top, end] of [
        [link.from, link.to],
        [link.to, link.from],
      ]) {
        if (
          end.body !== null &&
          !top.free &&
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
      const free = [...rods].find(
        ({ from, to }) =>
          (from.body !== null && !held.has(from.body)) ||
          (to.body !== null && !held.has(to.body)),
      );
      if (!free) {
        break;
      }
      // nothing holds these: one of them holds the others
      held.add((free.from.body ?? free.to.body)!);
    }
  }

  // what is pinned to the page still touches what stays there
  const page = world.createBody();
  const pinned = pins.map(({ at, body, on, rules }) => {
    const joint = new RevoluteJoint(
      {},
      on === null ? page : made[on],
      made[body],
      toWorld(at),
    );
    world.createJoint(joint);
    return { joint, body, on, rules: { ...rules } };
  });
  /** a motor, or one that only holds against: friction */
  const drive = (index: number) => {
    const { joint, rules } = pinned[index];
    const { motorSpeed, motorTorque = TORQUE, hingeFriction = 0 } = rules;
    const turns = motorSpeed !== undefined;
    joint.enableMotor(turns || hingeFriction > 0);
    joint.setMotorSpeed(motorSpeed ?? 0);
    joint.setMaxMotorTorque(turns ? motorTorque : hingeFriction);
  };
  pins.forEach((_, i) => drive(i));
  for (const { pins: pair, ratio } of gears) {
    const [a, b] = pair.map((pin) => pinned[pin].joint);
    world.createJoint(
      new GearJoint({}, a.getBodyB(), b.getBodyB(), a, b, ratio),
    );
  }

  /** The two ends of what isn't carried, where they are now. */
  const ends = new Map<Link, () => [XY, XY]>();
  const joints = new Map<Link, DistanceJoint | RopeJoint | PulleyJoint>();
  /** of ropes that are fixed somewhere between two bodies: the other side */
  const moreJoints: RopeJoint[] = [];
  const springRules = new Map<Link, Rules>();
  /** a spring is told by how fast it swings, which depends on the masses */
  const tune = (link: Link) => {
    const joint = joints.get(link);
    if (link.type !== "spring" || !(joint instanceof DistanceJoint)) {
      return;
    }
    const { stiffness = STIFFNESS, damping = 0 } = springRules.get(link)!;
    // what stays has no mass here
    const inverse = [joint.getBodyA(), joint.getBodyB()]
      .map((body) => body.getMass())
      .reduce((sum, mass) => sum + (mass && 1 / mass), 0);
    const omega = Math.sqrt(stiffness * inverse);
    joint.setFrequency(omega / (2 * Math.PI));
    joint.setDampingRatio(
      (damping * inverse) / (2 * omega) -
        (step * omega < 0.5 ? (LOST * step * omega) / 2 : 0),
    );
  };
  const ropes = new Map<Link, Rope>();
  /** the first thing in the way of a rope, but for what is on it */
  const stopsFor =
    (own: readonly PlanckBody[]): Stops =>
    ([ax, ay], [bx, by]) => {
      let found = null as ReturnType<Stops>;
      if (Math.hypot(bx - ax, by - ay) > 1e-6) {
        world.rayCast(
          new Vec2(ax, ay),
          new Vec2(bx, by),
          (fixture, point, normal, part) => {
            if (fixture.isSensor() || own.includes(fixture.getBody())) {
              return -1;
            }
            found = { at: [point.x, point.y], side: [normal.x, normal.y] };
            return part;
          },
        );
      }
      return found;
    };
  const tie = (link: Link, key: Link) => {
    const path = link.path.map(([x, y]): Spot => [x / METRE, y / METRE]);
    const long = lengthOf(path);
    const holds = [
      { share: 0, body: link.from.body, free: link.from.free },
      ...(link.pins ?? []).map((share) => ({ share, body: null, free: false })),
      { share: 1, body: link.to.body, free: link.to.free },
    ]
      .filter(({ free }) => !free)
      .map(({ share, body }) => {
        const spot = new Vec2(...spotAt(path, share));
        const on = bodyAt(body);
        const local = on.getLocalPoint(spot);
        const at = (): Spot => {
          const { x, y } = on.getWorldPoint(local);
          return [x, y];
        };
        return { share, on, local, body, at };
      });
    // each part between two that hold it is never longer than it was
    holds.slice(1).forEach((to, i) => {
      const from = holds[i];
      if (from.body === null && to.body === null) {
        return;
      }
      const joint = new RopeJoint({
        // what is not wound on a wheel can't be shorter than from end to end
        maxLength: Math.max(
          (to.share - from.share) * long,
          Vec2.distance(
            from.on.getWorldPoint(from.local),
            to.on.getWorldPoint(to.local),
          ),
        ),
        bodyA: from.on,
        bodyB: to.on,
        localAnchorA: from.local,
        localAnchorB: to.local,
        collideConnected: true,
      });
      world.createJoint(joint);
      if (joints.has(key)) {
        moreJoints.push(joint);
      } else {
        joints.set(key, joint);
      }
    });
    const rope = createRope(
      path,
      holds,
      stopsFor(holds.flatMap(({ body, on }) => (body === null ? [] : [on]))),
    );
    ropes.set(key, rope);
    ends.set(key, () => {
      const all = rope.path();
      return [all[0], all[all.length - 1]].map(
        ([x, y]): XY => [x * METRE, y * METRE],
      ) as [XY, XY];
    });
  };
  /** `key` is the link as it was drawn, if it isn't there any more. */
  const join = (link: Link, key = link) => {
    if (link.type === "rope" && !link.over) {
      tie(link, key);
      return;
    }
    const spring = link.type === "spring";
    const [a, b] = [bodyAt(link.from.body), bodyAt(link.to.body)];
    // a spring pulls at the middle, so that it doesn't turn what it holds
    const [from, to] = [link.from, link.to].map(({ at, body }) =>
      spring && body !== null ? made[body].getPosition().clone() : toWorld(at),
    );
    const { over } = link;
    const joint = over
      ? new PulleyJoint(
          { collideConnected: true },
          a,
          b,
          toWorld(over[0]),
          toWorld(over[over.length - 1]),
          from,
          to,
          1,
        )
      : new DistanceJoint(
          spring ? { frequencyHz: 1, collideConnected: true } : {},
          a,
          b,
          from,
          to,
        );
    world.createJoint(joint);
    joints.set(key, joint);
    springRules.set(key, { ...link.rules });
    tune(key);
    const [localA, localB] = [
      a.getLocalPoint(toWorld(link.from.at)),
      b.getLocalPoint(toWorld(link.to.at)),
    ];
    ends.set(key, () => [
      toDrawing(a.getWorldPoint(localA)),
      toDrawing(b.getWorldPoint(localB)),
    ]);
  };
  for (const link of links) {
    if (!carriers.has(link) && !later.has(link)) {
      join(link);
    }
  }

  // ---- what surfaces do ----

  const pushed = new Map<PlanckBody, Pushed>(
    made.map((body) => [
      body,
      { normal: new Vec2(), friction: new Vec2(), touches: false },
    ]),
  );
  /** what hit something in this step */
  const struck = new Set<PlanckBody>();
  /** balls that hit the ground in this step: where, and straight from what */
  const hits = new Map<
    PlanckBody,
    { at: Vec2; normal: Vec2; bounce: number }
  >();
  /** how the ground lay below each ball when it last touched it */
  const lay = new Map<PlanckBody, { on: Fixture; normal: Vec2; at: Vec2 }>();
  /** alone, not a part of a group, which may turn as it is hit */
  const isBall = (fixture: Fixture) =>
    fixture.getType() === "circle" &&
    !fixture.getNext() &&
    fixture.getBody().getFixtureList() === fixture;
  /** m/s with which two that touch come together */
  const closing = (contact: Contact, normal: Vec2) =>
    Vec2.dot(
      Vec2.sub(
        contact.getFixtureA().getBody().getLinearVelocity(),
        contact.getFixtureB().getBody().getLinearVelocity(),
      ),
      normal,
    );
  /**
   * Balls in a row hand a hit on, one after the other. The engine would solve
   * all that touch at once, and push each a little: what is at rest against a
   * ball that is just being hit has to wait for the next step.
   */
  const handOn = (contact: Contact, normal: Vec2) => {
    const pair = [
      contact.getFixtureA().getBody(),
      contact.getFixtureB().getBody(),
    ];
    if (closing(contact, normal) <= Settings.velocityThreshold) {
      if (pair.some((body) => struck.has(body))) {
        contact.setEnabled(false);
      }
      return;
    }
    for (const body of pair) {
      struck.add(body);
      for (let edge = body.getContactList(); edge; edge = edge.next) {
        const next = edge.contact;
        const manifold = next.isTouching() && next.getWorldManifold(null);
        if (
          manifold &&
          isBall(next.getFixtureA()) &&
          isBall(next.getFixtureB()) &&
          closing(next, manifold.normal as Vec2) <= Settings.velocityThreshold
        ) {
          next.setEnabled(false);
        }
      }
    }
  };
  const meetGround = (contact: Contact, along: Vec2) => {
    const [a, b] = [contact.getFixtureA(), contact.getFixtureB()];
    const [on, body, normal] =
      a.getBody() === ground
        ? [a, b.getBody(), along]
        : [b, a.getBody(), Vec2.neg(along)];
    const before = lay.get(body);
    lay.set(body, { on, normal, at: body.getPosition().clone() });
    if (body.getJointList()) {
      return;
    }
    const speed = body.getLinearVelocity();
    const into = -Vec2.dot(speed, normal);
    const same = before?.on === on ? Vec2.dot(before.normal, normal) : 0;
    if (
      on.getType() === "chain" &&
      into > 0 &&
      same > CURVED &&
      same < 1 - 1e-9 &&
      // along it, not onto it
      into ** 2 < (1 - CURVED ** 2) * speed.lengthSquared()
    ) {
      // a curve is short straight pieces here: it turns what rolls along it,
      // and takes no speed from it, as each corner would
      const flat = Vec2.combine(1, speed, into, normal);
      flat.normalize();
      body.setLinearVelocity(Vec2.mul(speed.length(), flat));
    } else if (into > Settings.velocityThreshold && !hits.has(body)) {
      hits.set(body, {
        ...{ at: body.getPosition().clone(), normal },
        bounce: contact.getRestitution(),
      });
    }
  };
  world.on("pre-solve", (contact) => {
    const [a, b] = [contact.getFixtureA(), contact.getFixtureB()];
    const [one, other] = [rulesOf.get(a), rulesOf.get(b)];
    if (!one || !other) {
      return;
    }
    const manifold = contact.getWorldManifold(null);
    if (manifold && contact.getManifold().pointCount) {
      const normal = Vec2.clone(manifold.normal as Vec2);
      if (a.getBody() === ground || b.getBody() === ground) {
        if (isBall(a) || isBall(b)) {
          meetGround(contact, normal);
        }
      } else if (isBall(a) && isBall(b)) {
        handOn(contact, normal);
      }
    }
    let slips = false;
    if (manifold) {
      const count = contact.getManifold().pointCount;
      const { normal } = manifold;
      for (let i = 0; i < count; i++) {
        const point = manifold.points[i];
        const speed = Vec2.sub(
          b.getBody().getLinearVelocityFromWorldPoint(point),
          a.getBody().getLinearVelocityFromWorldPoint(point),
        );
        slips ||= Math.abs(speed.x * -normal.y + speed.y * normal.x) > STICKS;
      }
    }
    contact.setFriction(
      slips
        ? mixed(one.friction, other.friction)
        : mixed(
            one.staticFriction ?? one.friction,
            other.staticFriction ?? other.friction,
          ),
    );
  });
  world.on("post-solve", (contact, impulse) => {
    const manifold = contact.getWorldManifold(null);
    if (!manifold) {
      return;
    }
    const { normal } = manifold;
    const count = contact.getManifold().pointCount;
    let [straight, along] = [0, 0];
    for (let i = 0; i < count; i++) {
      straight += impulse.normalImpulses[i];
      along += impulse.tangentImpulses[i];
    }
    for (const [fixture, sign] of [
      [contact.getFixtureA(), -1],
      [contact.getFixtureB(), 1],
    ] as const) {
      const sum = pushed.get(fixture.getBody());
      if (sum) {
        sum.touches = true;
        sum.normal.add(Vec2.mul(sign * straight, normal));
        // the tangent of the engine is the normal, turned clockwise
        sum.friction.add(Vec2.mul(sign * along, new Vec2(normal.y, -normal.x)));
      }
    }
  });
  /**
   * The engine gives a step's whole fall to what hits the ground within it,
   * so that a ball which loses nothing would rise higher each time. What it
   * has after the hit follows from where it was, and where it hit.
   */
  const move = () => {
    struck.clear();
    hits.clear();
    const before = made.map((body) => ({
      at: body.getPosition().clone(),
      speed: body.getLinearVelocity().clone(),
    }));
    world.step(step, 4, 1);
    lay.forEach(({ at }, body) => {
      if (Vec2.distance(at, body.getPosition()) > HOP) {
        lay.delete(body);
      }
    });
    hits.forEach(({ at, normal, bounce }, body) => {
      const { at: from, speed } = before[made.indexOf(body)];
      const down =
        -Vec2.dot(world.getGravity(), normal) * body.getGravityScale();
      const now = body.getLinearVelocity();
      const up = Vec2.dot(now, normal);
      if (up <= 0 || struck.has(body)) {
        return;
      }
      // in steps, speeds are half a step ahead of places
      const ahead = (down * step) / 2;
      const into = -Vec2.dot(speed, normal);
      const hit =
        into * (into + 2 * ahead) +
        2 * down * Vec2.dot(Vec2.sub(from, at), normal);
      const left =
        bounce ** 2 * hit -
        2 * down * Vec2.dot(Vec2.sub(body.getPosition(), at), normal);
      const right = ahead + Math.sqrt(Math.max(0, left + ahead ** 2));
      body.setLinearVelocity(Vec2.combine(1, now, right - up, normal));
    });
  };
  return {
    world,
    move,
    ground,
    made,
    carriers,
    ends,
    hinges,
    joints,
    moreJoints,
    ropes,
    springRules,
    pushed,
    rulesOf,
    rulesAt,
    groundOf,
    weigh,
    tune,
    join,
    pinned,
    drive,
  };
};

const wayOf = (points: readonly XY[]) =>
  points.reduce(
    (sum, [x, y], i) =>
      i ? sum + Math.hypot(x - points[i - 1][0], y - points[i - 1][1]) : 0,
    0,
  );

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

/** `fine`: with so many times the steps, to see how much they matter. */
export const createMotion = (scene: Scene, fine = 1): Motion => {
  const step = (scene.bodies.length > MANY ? 2 * STEP : STEP) / fine;
  let now = build(scene, step);
  /** links that didn't begin as they were drawn */
  let added = new Set<Link>();
  let rest = 0;
  /** the changes of speed over the last tick */
  let gained: Vec2[] = scene.bodies.map(() => new Vec2());
  let ticked = 0;
  let pulling: MouseJoint | null = null;

  const indexOf = (id: string) =>
    scene.bodies.findIndex(({ ids }) => ids.includes(id));

  const pinOf = (id: string) =>
    (scene.pins ?? []).findIndex((one) => one.id === id);

  /** m from the middle of each to the nearest of its edges */
  const inside = scene.bodies.map(
    (body) => Math.min(...partsOf(body).map(reachIn)) / METRE,
  );

  // ---- fluids ----

  const running = (scene.fluids ?? []).filter(({ rules }) => rules.flows);
  const standing = (scene.fluids ?? []).filter(({ rules }) => !rules.flows);
  const fluids = standing.map(({ id, points, rules }) => {
    const outline = points.map(([x, y]): Point => [x / METRE, y / METRE]);
    const [xs, ys] = [0, 1].map((i) => outline.map((point) => point[i]));
    return {
      ...{ id, outline, rules },
      isDented: isDented(outline),
      box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    };
  });
  /** as they were set last */
  let liquid = fluids.map(({ rules }) => ({ ...rules }));
  /** of each part of each body, around the middle of the body */
  const outlines = scene.bodies.map((body) =>
    partsOf(body).map(({ middle, radius, corners }) => {
      const [x, y] = [0, 1].map((i) => (middle[i] - body.middle[i]) / METRE);
      return (
        radius !== null
          ? roundOutline(radius / METRE)
          : corners.map(([a, b]): Point => [a / METRE, b / METRE])
      ).map(([a, b]): Point => [x + a, y + b]);
    }),
  );
  const areas = outlines.map((all) =>
    all.reduce((sum, outline) => sum + middleOf(outline).area, 0),
  );
  const reach = outlines.map((all) =>
    Math.max(...all.flat().map(([x, y]) => Math.hypot(x, y))),
  );
  const densityOf = ({ density = DENSITY.water }: Rules) => density;
  const lightest = Math.min(...running.map(({ rules }) => densityOf(rules)));
  const metres = (points: readonly XY[]) =>
    points.map(([x, y]): Point => [x / METRE, y / METRE]);
  const flow = running.length
    ? createFlow(
        running.map(({ id, points, rules }) => ({
          ...{ id, outline: metres(points), density: densityOf(rules) },
          // oils are lighter than what salts dissolve in
          polar: rules.polar ?? (densityOf(rules) < 970 ? 0 : 1),
        })),
        {
          grounds: scene.grounds
            .filter(({ rules }) => rules.collides !== false)
            .map(({ points, closed }) => ({ points: metres(points), closed })),
          bodies: outlines.map((all, i) => ({
            outlines: scene.bodies[i].rules.collides === false ? [] : all,
            pose: () => {
              const { x, y } = now.made[i].getPosition();
              const angle = now.made[i].getAngle();
              return { x, y, cos: Math.cos(angle), sin: Math.sin(angle) };
            },
          })),
          depth: running[0].rules.depth ?? DEPTH,
        },
      )
    : null;
  /** s since it went on last */
  let waited = 0;
  /** by the fluids, over the last tick, and what is under just now */
  let lifted = scene.bodies.map(() => ({ up: new Vec2(), under: 0 }));
  /** What the fluids do to a body in one step. */
  const float = (body: PlanckBody, i: number) => {
    const { x, y } = body.getPosition();
    lifted[i].under = 0;
    let outline: Point[][] | null = null;
    const floatPart = (
      wet: readonly Point[],
      {
        density = DENSITY.water,
        resistance = RESISTANCE,
        calming = CALMING,
      }: Rules,
      /** m/s that the liquid itself goes there, and how much of it is there */
      [flowX, flowY]: XY = [0, 0],
      full = 1,
    ) => {
      const part = middleOf(wet);
      if (!part.area) {
        return;
      }
      const { depth = DEPTH } = now.rulesAt(i);
      const moved = density * part.area * depth;
      const middle = new Vec2(part.middle[0], part.middle[1]);
      const down = Vec2.mul(body.getGravityScale(), now.world.getGravity());
      const up = Vec2.mul(-moved, down);
      body.applyForce(up, middle);
      lifted[i].up.add(Vec2.mul(step, up));
      lifted[i].under += (full * part.area) / areas[i];
      // what slows takes no more of the speed than there is, however light it
      // is: as if reckoned with the speed at the end of the step
      const mass = body.getMass();
      const speed = Vec2.sub(
        body.getLinearVelocityFromWorldPoint(middle),
        new Vec2(flowX, flowY),
      );
      const fast = speed.length();
      const holds =
        0.5 *
          density *
          resistance *
          depth *
          fast *
          across(wet, [speed.x, speed.y]) +
        calming * moved;
      if (holds) {
        body.applyForce(
          Vec2.mul(-holds / (1 + (holds * step) / mass), speed),
          middle,
        );
      }
      if (calming) {
        const inertia = body.getInertia();
        const turns = (calming * moved * part.area) / (2 * Math.PI);
        body.applyTorque(
          (-turns / (1 + (turns * step) / inertia)) * body.getAngularVelocity(),
        );
      }
    };
    const outlineNow = () => {
      if (!outline) {
        const [cos, sin] = [
          Math.cos(body.getAngle()),
          Math.sin(body.getAngle()),
        ];
        outline = outlines[i].map((points) =>
          points.map(
            ([px, py]): Point => [
              x + cos * px - sin * py,
              y + sin * px + cos * py,
            ],
          ),
        );
      }
      return outline;
    };
    flow?.besides(i).forEach(({ top, bottom, density, speed }) => {
      const [left, right] = [x - reach[i] - 1, x + reach[i] + 1];
      const band: Point[] = [
        ...([
          [left, top],
          [right, top],
          [right, bottom],
          [left, bottom],
        ] as const),
      ];
      const { resistance, calming } = running[0].rules;
      outlineNow().forEach((points) =>
        floatPart(
          cutOut(points, band),
          { density, resistance, calming },
          speed,
          Math.min(1, density / lightest),
        ),
      );
    });
    fluids.forEach(({ outline: area, box, isDented }, k) => {
      if (
        x + reach[i] < box[0] ||
        y + reach[i] < box[1] ||
        x - reach[i] > box[2] ||
        y - reach[i] > box[3]
      ) {
        return;
      }
      outlineNow().forEach((points) =>
        // what cuts must have no dents: a body never has any
        floatPart(
          isDented ? cutOut(area, points) : cutOut(points, area),
          liquid[k],
        ),
      );
    });
  };

  // ---- zones with a field ----

  const zones = (scene.fields ?? []).map(({ id, points, rules }) => ({
    ...{ id, rules },
    outline: points.map(([x, y]): Point => [x / METRE, y / METRE]),
  }));
  /** as they were set last */
  let set = zones.map(({ rules }) => ({ ...rules }));
  const zonesNow = () =>
    zones.map(({ id, outline }, i): ZoneNow => {
      const { magnetic = 0, electricX = 0, electricY = 0 } = set[i];
      const { magneticX = 0, magneticY = 0 } = set[i];
      return {
        ...{ id, outline, magnetic },
        electric: [electricX, -electricY],
        inPage: [magneticX, -magneticY],
      };
    });
  /** Where zones lie on each other, their fields add up. */
  const zoneAt = (at: XY) => {
    const found = {
      magnetic: 0,
      electric: [0, 0] as [number, number],
      inPage: [0, 0] as [number, number],
    };
    for (const { outline, magnetic, electric, inPage } of zonesNow()) {
      if (isWithin([at[0], at[1]], outline as Point[])) {
        found.magnetic += magnetic;
        found.electric[0] += electric[0];
        found.electric[1] += electric[1];
        found.inPage[0] += inPage[0];
        found.inPage[1] += inPage[1];
      }
    }
    return found;
  };

  // ---- from afar ----

  const grounds = scene.grounds.map(({ id, points }) => {
    const [xs, ys] = [0, 1].map((i) => points.map((point) => point[i]));
    const middle = [xs, ys].map(
      (all) => (Math.min(...all) + Math.max(...all)) / 2 / METRE,
    );
    const at: XY = [middle[0], middle[1]];
    const half = halfOf(
      points.map(([x, y]) => [x / METRE - at[0], y / METRE - at[1]] as const),
      null,
    );
    return { id, at, half };
  });
  const farActing = () => [
    ...now.made.map((body, i) => {
      const { x, y } = body.getPosition();
      const { pulls = 0, charge = 0 } = now.rulesAt(i);
      const at: XY = [x, y];
      return { at, mass: body.getMass(), pulls, charge, moves: true };
    }),
    ...grounds.map(({ id, at }) => {
      const { pulls = 0, charge = 0 } =
        now.rulesOf.get(now.groundOf.get(id)!) ?? {};
      return { at, mass: 0, pulls, charge, moves: false };
    }),
  ];
  const mutual = () => {
    const all = farActing();
    return all.some(({ pulls, charge }) => pulls || charge)
      ? between(all)
      : null;
  };

  // ---- magnets ----

  const halves = scene.bodies.map(({ corners, radius }) => {
    const [x, y] = halfOf(corners, radius);
    return new Vec2(x / METRE, y / METRE);
  });
  /** those of a circuit, with what flows in them just now */
  let coils: readonly LiveCoil[] = [];
  /** Of the bodies, and then of what stays; null if there are none. */
  const magnetsNow = () => {
    const poles: Pole[] = [];
    const wires: Wire[] = [];
    const add = (of: number, at: XY, rules: Rules, half: () => XY) => {
      const { magnet, current, depth: long = DEPTH } = rules;
      if (magnet) {
        poles.push(...polesOf(of, at, half(), magnet));
      }
      if (current) {
        wires.push({ of, at, current, long });
      }
    };
    now.made.forEach((body, i) => {
      const { x, y } = body.getPosition();
      add(i, [x, y], now.rulesAt(i), () => {
        const half = body.getWorldVector(halves[i]);
        return [half.x, half.y];
      });
    });
    grounds.forEach(({ id, at, half }, i) => {
      const rules = now.rulesOf.get(now.groundOf.get(id)!) ?? {};
      add(now.made.length + i, at, rules, () => half);
    });
    return poles.length || wires.length || coils.length
      ? { poles, wires, coils }
      : null;
  };
  /** What pushes them where, by each other and by the zones they are in. */
  const magnetic = (all: Magnets) => {
    const found = pushes(all);
    const { poles, wires, coils } = all;
    const byCoils = { poles: [], wires: [], coils };
    return found.map(({ of, at, force }, i) => {
      const zone = zoneAt(at).inPage;
      const coil = magneticAt(byCoils, at);
      const inPage: XY = [zone[0] + coil[0], zone[1] + coil[1]];
      const wire = wires[i - poles.length];
      const [x, y] = wire
        ? onWire(wire, inPage)
        : inPage.map((part) => part * poles[i].strength);
      return { of, at, force: [force[0] + x, force[1] + y] as const };
    });
  };

  /** what is set for the bodies goes for the ropes too */
  const pull = () => (now.made[0]?.getGravityScale() ?? 1) * GRAVITY;
  const one = () => {
    const magnets = magnetsNow();
    if (magnets) {
      for (const { of, at, force } of magnetic(magnets)) {
        now.made[of]?.applyForce(new Vec2(...force), new Vec2(...at));
      }
    }
    now.pinned.forEach(({ joint, body, on, rules }) => {
      const { hingeDamping } = rules;
      if (hingeDamping) {
        const held = [body, ...(on === null ? [] : [on])].map(
          (i) => now.made[i],
        );
        // how hard both are to turn against each other, around the hinge
        const inertia =
          1 /
          held.reduce((sum, one) => {
            const away = Vec2.distance(one.getPosition(), joint.getAnchorB());
            return sum + 1 / (one.getInertia() + one.getMass() * away ** 2);
          }, 0);
        // what is left of the speed after this time, never less than none
        const lost = 1 - Math.exp((-hingeDamping * step) / inertia);
        const torque = (joint.getJointSpeed() * inertia * lost) / step;
        held.forEach((one, i) => one.applyTorque(i ? torque : -torque));
      }
    });
    mutual()?.forEach(({ force }, i) => {
      if (i < now.made.length) {
        now.made[i].applyForceToCenter(new Vec2(...force));
      }
    });
    if (zones.length) {
      now.made.forEach((body, i) => {
        const { charge } = now.rulesAt(i);
        if (!charge || !body.isActive()) {
          return;
        }
        const { x, y } = body.getPosition();
        const { magnetic, electric } = zoneAt([x, y]);
        if (magnetic || electric[0] || electric[1]) {
          const speed = body.getLinearVelocity();
          body.setLinearVelocity(
            new Vec2(
              ...throughField(
                [speed.x, speed.y],
                charge / body.getMass(),
                ...([electric, magnetic, step] as const),
              ),
            ),
          );
        }
      });
    }
    if (fluids.length || flow) {
      now.made.forEach((body, i) => body.isActive() && float(body, i));
    }
    let isFast = scene.bodies.length <= MANY;
    now.made.forEach((body, i) => {
      const { radius } = scene.bodies[i];
      // small and fast, it would jump over others, or over a thin floor. To
      // look for that takes long: where many are, only while one needs it
      const way = (body.getLinearVelocity().length() * step) / inside[i];
      body.setBullet(radius !== null && way > 0.5);
      isFast ||= way > 0.25;
      const { drag, dragSquared, forceX, forceY, torque } = now.rulesAt(i);
      if (drag) {
        // what the air takes of the speed in this time, never more than all
        const left = Math.exp((-drag * step) / body.getMass());
        body.setLinearVelocity(Vec2.mul(left, body.getLinearVelocity()));
      }
      if (dragSquared) {
        // v' = −k·v²/m, solved for this time
        const speed = body.getLinearVelocity().length();
        const left = 1 / (1 + (dragSquared * speed * step) / body.getMass());
        body.setLinearVelocity(Vec2.mul(left, body.getLinearVelocity()));
      }
      if (forceX || forceY) {
        body.applyForceToCenter(new Vec2(forceX ?? 0, -(forceY ?? 0)));
      }
      if (torque) {
        body.applyTorque(torque);
      }
    });
    now.world.setContinuousPhysics(isFast);
    now.move();
    now.ropes.forEach((rope, link) =>
      rope.step(step, link.rules.gravity ?? pull()),
    );
    waited += step;
    if (flow && waited > FLOWS - 1e-9) {
      const down = now.world.getGravity();
      const most = now.made[0]?.getGravityScale() ?? 1;
      flow.tick(waited, [down.x * most, down.y * most]);
      waited = 0;
    }
  };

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
        ...(link.type === "rope" &&
          !link.over && {
            nails: [
              ...[link.from, link.to].flatMap(({ at, body, free, hung }) =>
                body !== null || free || hung ? [] : [at],
              ),
              ...(link.pins ?? []).map((share): XY => {
                const [x, y] = spotAt(link.path, share);
                return [x, y];
              }),
            ],
          }),
        ...((link.over || link.type === "rope") && {
          path: () => {
            const rope = now.ropes.get(link);
            if (rope) {
              return rope.path().map(([x, y]): XY => [x * METRE, y * METRE]);
            }
            const [from, to] = now.ends.get(link)!();
            return [from, ...link.over!, to];
          },
        }),
        matrix: () => {
          const carrier = now.carriers.get(link);
          return carrier
            ? withBody(carrier, scene.bodies[now.made.indexOf(carrier)].middle)
            : stretched(link.from.at, link.to.at, ...now.ends.get(link)!());
        },
      })),
      ...(scene.pins ?? []).map(({ id, body }) => ({
        ids: [id],
        matrix: () => withBody(now.made[body], scene.bodies[body].middle),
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
        one();
        rest -= step;
      }
    },
    tick: (seconds) => {
      const steps = Math.max(1, Math.round(seconds / step));
      lifted.forEach(({ up }) => up.setZero());
      const before = now.made.map((body) => body.getLinearVelocity().clone());
      for (const sum of now.pushed.values()) {
        sum.normal.setZero();
        sum.friction.setZero();
        sum.touches = false;
      }
      for (let i = 0; i < steps; i++) {
        one();
      }
      ticked = steps * step;
      gained = now.made.map((body, i) =>
        Vec2.sub(body.getLinearVelocity(), before[i]),
      );
    },
    change: (id, rule, value) => {
      if (typeof value === "number" && !Number.isFinite(value)) {
        return false;
      }
      const link = scene.links.find((one) => one.id === id);
      if (link) {
        const rules = now.springRules.get(link);
        if (rules && (rule === "stiffness" || rule === "damping")) {
          rules[rule] = Number(value);
          now.tune(link);
          return true;
        }
        return false;
      }
      const pin = pinOf(id);
      if (pin >= 0) {
        if (
          rule !== "hingeFriction" &&
          rule !== "hingeDamping" &&
          rule !== "motorSpeed" &&
          rule !== "motorTorque"
        ) {
          return false;
        }
        now.pinned[pin].rules[rule] =
          value === null ? undefined : Number(value);
        now.drive(pin);
        return true;
      }
      const fluid = fluids.findIndex((one) => one.id === id);
      if (fluid >= 0) {
        if (rule !== "density" && rule !== "resistance" && rule !== "calming") {
          return false;
        }
        liquid[fluid][rule] = value === null ? undefined : Number(value);
        return true;
      }
      const zone = zones.findIndex((one) => one.id === id);
      if (zone >= 0) {
        if (
          rule !== "magnetic" &&
          rule !== "electricX" &&
          rule !== "electricY" &&
          rule !== "magneticX" &&
          rule !== "magneticY"
        ) {
          return false;
        }
        set[zone][rule] = value === null ? undefined : Number(value);
        return true;
      }
      const index = indexOf(id);
      const standing = now.groundOf.get(id);
      const fixtures =
        index >= 0 ? fixturesOf(now.made[index]) : standing ? [standing] : [];
      const [fixture] = fixtures;
      const rules = fixture && now.rulesOf.get(fixture);
      if (!fixture || !rules) {
        return false;
      }
      if (value === null) {
        // as if nobody had set it: for friction, it is up to the other then
        delete rules[rule];
        return rule === "friction" || rule === "staticFriction";
      }
      if (rule === "collides") {
        rules.collides = !!value;
        fixtures.forEach((one) => one.setSensor(!value));
        return true;
      }
      const number = Number(value);
      rules[rule] = number;
      if (rule === "bounce") {
        fixtures.forEach((one) => one.setRestitution(number));
        for (
          let contact = now.world.getContactList();
          contact;
          contact = contact.getNext()
        ) {
          contact.resetRestitution();
        }
      }
      if (index < 0) {
        return (
          rule === "bounce" ||
          rule === "friction" ||
          rule === "staticFriction" ||
          rule === "pulls" ||
          rule === "charge" ||
          rule === "magnet" ||
          rule === "current"
        );
      }
      const body = now.made[index];
      if (rule === "weight") {
        // said last, it counts
        delete rules.mass;
        delete rules.density;
      }
      if (rule === "density") {
        delete rules.mass;
      }
      if (["mass", "weight", "density", "depth"].includes(rule)) {
        now.weigh(index);
        for (const one of now.joints.keys()) {
          now.tune(one);
        }
      } else if (rule === "gravity") {
        body.setGravityScale(number / GRAVITY);
      } else if (rule === "speedX" || rule === "speedY") {
        const { x, y } = body.getLinearVelocity();
        body.setLinearVelocity(
          rule === "speedX" ? new Vec2(number, y) : new Vec2(x, -number),
        );
      } else if (rule === "spin") {
        body.setAngularVelocity(number);
      }
      return true;
    },
    lean: (angle) =>
      now.world.setGravity(
        new Vec2(GRAVITY * Math.sin(angle), GRAVITY * Math.cos(angle)),
      ),
    read: (id) => {
      const index = indexOf(id);
      if (index < 0) {
        return null;
      }
      const body = now.made[index];
      const { normal, friction, touches } = now.pushed.get(body)!;
      const mass = body.getMass();
      const { x: speedX, y: speedY } = body.getLinearVelocity();
      const { x: atX, y: atY } = body.getPosition();
      const down = now.world.getGravity();
      const scale = mass * body.getGravityScale();
      const { force: afar = [0, 0], stored: own = 0 } = mutual()?.[index] ?? {};
      const pulled: [number, number] = [afar[0], afar[1]];
      let stored = own;
      const magnets = magnetsNow();
      if (magnets) {
        for (const { of, force } of magnetic(magnets)) {
          if (of === index) {
            pulled[0] += force[0];
            pulled[1] += force[1];
          }
        }
        // those that stay have no share in it
        stored += storedIn(magnets.poles, index, now.made.length);
      }
      const over = (sum: Vec2): XY =>
        ticked ? [sum.x / ticked, sum.y / ticked] : [0, 0];
      return {
        mass,
        inertia: body.getInertia(),
        at: [atX, atY],
        angle: body.getAngle(),
        speed: [speedX, speedY],
        spin: body.getAngularVelocity(),
        acceleration: over(gained[index]),
        normal: over(normal),
        friction: over(friction),
        weight: [down.x * scale, down.y * scale],
        touches,
        buoyancy: over(lifted[index].up),
        under: Math.min(1, lifted[index].under),
        density: mass / (areas[index] * (now.rulesAt(index).depth ?? DEPTH)),
        ...{ pulled, stored },
      };
    },
    readLink: (id) => {
      const link = scene.links.find((one) => one.id === id);
      if (!link) {
        return null;
      }
      const joint = now.joints.get(link);
      if (joint) {
        const [a, b] = [joint.getAnchorA(), joint.getAnchorB()];
        const { over } = link;
        return {
          length: over
            ? wayOf([toDrawing(a), ...over, toDrawing(b)]) / METRE
            : lengthOf(
                now.ropes.get(link)?.path() ?? [
                  [a.x, a.y],
                  [b.x, b.y],
                ],
              ),
          force: ticked ? joint.getReactionForce(1 / step).length() : 0,
        };
      }
      const rope = now.ropes.get(link);
      if (rope) {
        return { length: lengthOf(rope.path()), force: 0 };
      }
      const [a, b] = [link.from.at, link.to.at];
      return {
        length: Math.hypot(b[0] - a[0], b[1] - a[1]) / METRE,
        force: loose(link)
          ? 0
          : now.hinges[
              [...now.carriers.keys()]
                .filter((one) => !loose(one))
                .indexOf(link)
            ]
              .getReactionForce(1 / step)
              .length(),
      };
    },
    setCoils: (now) => {
      coils = now;
    },
    fields: () => {
      const magnets = magnetsNow() ?? NO_MAGNETS;
      const ids = [
        ...scene.bodies.map((body) => body.ids),
        ...grounds.map(({ id }) => [id]),
      ];
      return {
        charges: farActing().flatMap(({ at, charge }, i) =>
          charge ? [{ ids: ids[i], at, charge }] : [],
        ),
        zones: zonesNow(),
        magnets,
        zoneAt: (at) => zoneAt(at).inPage,
        magneticAt: (at) => {
          const [x, y] = magneticAt(magnets, at);
          const { inPage } = zoneAt(at);
          return [x + inPage[0], y + inPage[1]];
        },
      };
    },
    fieldOver: (at, id) => {
      const own = id === undefined ? -1 : indexOf(id);
      const ground = grounds.findIndex((one) => one.id === id);
      const mine = own >= 0 ? own : ground >= 0 ? now.made.length + ground : -1;
      const others = farActing().filter(
        ({ charge }, i) => charge && i !== mine,
      );
      const zone = zoneAt(at);
      const [x, y] = fieldAt(others, at);
      const [bx, by] = magneticAt(magnetsNow() ?? NO_MAGNETS, at, mine);
      return {
        electric: [x + zone.electric[0], y + zone.electric[1]],
        potential: potentialAt(others, at),
        magnetic: zone.magnetic,
        inPage: [bx + zone.inPage[0], by + zone.inPage[1]],
      };
    },
    readPin: (id) => {
      const joint = now.pinned[pinOf(id)]?.joint;
      return joint
        ? {
            angle: joint.getJointAngle(),
            speed: joint.getJointSpeed(),
            torque: ticked ? joint.getMotorTorque(1 / step) : 0,
          }
        : null;
    },
    gaps: () => {
      let worst = 0;
      for (const hinge of [
        ...now.hinges,
        ...now.pinned.map(({ joint }) => joint),
      ]) {
        worst = Math.max(
          worst,
          Vec2.distance(hinge.getAnchorA(), hinge.getAnchorB()),
        );
      }
      for (const joint of [...now.joints.values(), ...now.moreJoints]) {
        const long = Vec2.distance(joint.getAnchorA(), joint.getAnchorB());
        if (joint instanceof PulleyJoint) {
          worst = Math.max(
            worst,
            Math.abs(
              joint.getCurrentLengthA() +
                joint.getCurrentLengthB() -
                joint.getLengthA() -
                joint.getLengthB(),
            ),
          );
        } else if (joint instanceof RopeJoint) {
          worst = Math.max(worst, long - joint.getMaxLength());
        } else if (!joint.getFrequency()) {
          worst = Math.max(worst, Math.abs(long - joint.getLength()));
        }
      }
      return worst;
    },
    stop: (id) => {
      const body = now.made[indexOf(id)];
      body?.setLinearVelocity(new Vec2());
      body?.setAngularVelocity(0);
      body?.setActive(false);
    },
    flow,
    sound: () =>
      (flow?.sound() ?? true) &&
      now.made.every((body) => {
        const { x, y } = body.getPosition();
        return (
          Math.abs(x) < 1e5 &&
          Math.abs(y) < 1e5 &&
          Number.isFinite(body.getAngle())
        );
      }),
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
          fixturesOf(candidate).some((fixture) => fixture.testPoint(spot)),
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
    hold: () => ({
      bodies: new Map(
        scene.bodies.map(({ ids }, i) => {
          const body = now.made[i];
          return [
            ids,
            {
              at: body.getPosition().clone(),
              angle: body.getAngle(),
              speed: body.getLinearVelocity().clone(),
              spin: body.getAngularVelocity(),
              active: body.isActive(),
            },
          ];
        }),
      ),
      links: new Map(
        scene.links.map((link) => {
          const joint = now.joints.get(link);
          return [
            link.id,
            added.has(link)
              ? {
                  path:
                    now.ropes
                      .get(link)
                      ?.path()
                      .map(([x, y]): XY => [x * METRE, y * METRE]) ??
                    now.ends.get(link)!(),
                  length:
                    joint instanceof RopeJoint
                      ? joint.getMaxLength()
                      : joint instanceof DistanceJoint
                      ? joint.getLength()
                      : 0,
                }
              : null,
          ];
        }),
      ),
      ropes: new Map([...now.ropes].map(([{ id }, rope]) => [id, rope.hold()])),
      waited,
      flow: flow?.hold() ?? null,
    }),
    takeOver: (held, same, drawn) => {
      release();
      const before = new Map(
        [...held.bodies].map(([ids, was]) => [same.bodyKey(ids), was]),
      );
      const places = scene.bodies.map(({ ids }) => {
        const key = same.bodyKey(ids);
        return key.split(",").every(same.placed) ? before.get(key) : undefined;
      });
      /** where a place of a body is by now that was there at the start */
      const placeNow = (at: XY, index: number | null): XY => {
        const was = index === null ? null : places[index];
        if (!was) {
          return at;
        }
        const from = Vec2.sub(toWorld(at), now.made[index!].getPosition());
        const [cos, sin] = [Math.cos(was.angle), Math.sin(was.angle)];
        return toDrawing({
          x: was.at.x + cos * from.x - sin * from.y,
          y: was.at.y + sin * from.x + cos * from.y,
        });
      };
      const ways = new Map<Link, { path: readonly XY[]; length: number }>();
      for (const link of scene.links) {
        const { id, from, to, path } = link;
        const isOld = same.placed(id) && held.links.has(id);
        const was = isOld ? held.links.get(id) : null;
        if (was) {
          ways.set(link, was);
        } else if (!isOld && !link.over) {
          const [a, b] = [from, to].map(({ at, body }) => placeNow(at, body));
          if (
            [from.at, to.at].some(
              ([x, y], i) => Math.hypot([a, b][i][0] - x, [a, b][i][1] - y) > 1,
            )
          ) {
            ways.set(link, {
              path: drawn.get(id) ?? [a, ...path.slice(1, -1), b],
              length: 0,
            });
          }
        }
      }
      added = new Set(ways.keys());
      if (added.size) {
        now = build(scene, step, added);
      }
      scene.bodies.forEach((_, i) => {
        const was = places[i];
        if (was) {
          const body = now.made[i];
          body.setTransform(was.at, was.angle);
          body.setLinearVelocity(was.speed);
          body.setAngularVelocity(was.spin);
          body.setActive(was.active);
        }
      });
      ways.forEach(({ path, length }, link) => {
        const { from, to } = link;
        now.join(
          {
            ...{ ...link, path: [...path] },
            from: { ...from, at: path[0] },
            to: { ...to, at: path[path.length - 1] },
          },
          link,
        );
        const joint = now.joints.get(link);
        if (length && joint instanceof RopeJoint) {
          joint.setMaxLength(length);
        } else if (length && joint instanceof DistanceJoint) {
          joint.setLength(length);
        }
      });
      for (const [{ id }, rope] of now.ropes) {
        const was = held.ropes.get(id);
        if (was && same.placed(id)) {
          rope.takeOver(was);
        }
      }
      if (flow && held.flow) {
        waited = held.waited;
        flow.takeOver(held.flow, same.whole);
      }
    },
    reset: () => {
      release();
      added = new Set();
      now = build(scene, step);
      rest = 0;
      ticked = 0;
      gained = scene.bodies.map(() => new Vec2());
      liquid = fluids.map(({ rules }) => ({ ...rules }));
      flow?.reset();
      waited = 0;
      set = zones.map(({ rules }) => ({ ...rules }));
      lifted = scene.bodies.map(() => ({ up: new Vec2(), under: 0 }));
    },
  };
};
