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
  RopeJoint,
  Settings,
  Vec2,
  World,
} from "../pages/planck";

import type { Rules } from "./rules";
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
const CORNERS_APART = 0.002;
/** what hangs hits like steel balls, what is loose like wood */
const HANGING = 1;
const LOOSE = 0.4;
const FRICTION = 0.5;
/**
 * Balls that hang side by side don't quite touch: one hit after the other
 * goes through to the last, all at once would push each a little.
 */
const GAP = 0.985;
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
};
/** What may change while it moves; anything else needs a new start. */
export type LiveRule =
  | "mass"
  | "weight"
  | "friction"
  | "staticFriction"
  | "bounce"
  | "gravity"
  | "stiffness"
  | "damping"
  | "drag"
  | "forceX"
  | "forceY"
  | "torque"
  | "speedX"
  | "speedY"
  | "spin"
  | "collides";

export type Motion = {
  /** what moves as one, in the order it was drawn */
  readonly parts: readonly { ids: readonly string[]; matrix(): Matrix }[];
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
  /** The worst of all links: how far apart what should hold is, in metres. */
  gaps(): number;
  /** Takes a body out of what happens: it stays where it is, for good. */
  stop(id: string): void;
  /** Nothing in it has become infinite or no number. */
  sound(): boolean;
  /** Takes what is there, or within `miss` of it, and tells which body. */
  grab(point: XY, miss: number): number | null;
  pull(point: XY): void;
  release(): void;
  reset(): void;
};

type PlanckBody = ReturnType<World["createBody"]>;
type Fixture = NonNullable<ReturnType<PlanckBody["getFixtureList"]>>;

const toWorld = ([x, y]: XY) => new Vec2(x / METRE, y / METRE);
const toDrawing = ({ x, y }: { x: number; y: number }): XY => [
  x * METRE,
  y * METRE,
];

type Pushed = { normal: Vec2; friction: Vec2; touches: boolean };

/** Of two surfaces; one that nobody set takes that of the other. */
const mixed = (a: number | undefined, b: number | undefined) =>
  a === undefined ? b ?? FRICTION : b === undefined ? a : Math.sqrt(a * b);

const build = ({ bodies, links, grounds }: Scene, step: number) => {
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
  const made = bodies.map(({ middle, radius, corners, rules }, i) => {
    const body = world.createDynamicBody({
      position: toWorld(middle),
      gravityScale: (rules.gravity ?? GRAVITY) / GRAVITY,
      linearVelocity: new Vec2(rules.speedX ?? 0, -(rules.speedY ?? 0)),
      angularVelocity: rules.spin ?? 0,
    });
    const fixture = body.createFixture(
      radius === null
        ? new Polygon(corners.map(toWorld))
        : new Circle((radius * (hanging.has(i) ? GAP : 1)) / METRE),
      {
        density: 1,
        friction: FRICTION,
        restitution: rules.bounce ?? (hanging.has(i) ? HANGING : LOOSE),
      },
    );
    fixture.setSensor(rules.collides === false);
    rulesOf.set(fixture, { ...rules });
    areas.push(body.getMass());
    return body;
  });
  const rulesAt = (index: number) =>
    rulesOf.get(made[index].getFixtureList()!)!;
  const weigh = (index: number) => {
    const { radius } = bodies[index];
    const { mass, weight } = rulesAt(index);
    made[index].getFixtureList()!.setDensity(
      mass !== undefined
        ? mass / areas[index]
        : // as heavy as it was drawn
          (weight ?? 1) *
            (radius !== null && hanging.has(index) ? 1 / GAP ** 2 : 1),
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
  const rods = new Set(links.filter(({ type }) => type === "rod"));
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
  const joints = new Map<Link, DistanceJoint | RopeJoint>();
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
    const joint =
      link.type === "rope"
        ? new RopeJoint({
            maxLength: Vec2.distance(from, to),
            bodyA: a,
            bodyB: b,
            localAnchorA: a.getLocalPoint(from),
            localAnchorB: b.getLocalPoint(to),
            collideConnected: true,
          })
        : new DistanceJoint(
            spring ? { frequencyHz: 1, collideConnected: true } : {},
            a,
            b,
            from,
            to,
          );
    world.createJoint(joint);
    joints.set(link, joint);
    springRules.set(link, { ...link.rules });
    tune(link);
    const [localA, localB] = [
      a.getLocalPoint(toWorld(link.from.at)),
      b.getLocalPoint(toWorld(link.to.at)),
    ];
    ends.set(link, () => [
      toDrawing(a.getWorldPoint(localA)),
      toDrawing(b.getWorldPoint(localB)),
    ]);
  }

  // ---- what surfaces do ----

  const pushed = new Map<PlanckBody, Pushed>(
    made.map((body) => [
      body,
      { normal: new Vec2(), friction: new Vec2(), touches: false },
    ]),
  );
  world.on("pre-solve", (contact) => {
    const [a, b] = [contact.getFixtureA(), contact.getFixtureB()];
    const [one, other] = [rulesOf.get(a), rulesOf.get(b)];
    if (!one || !other) {
      return;
    }
    const manifold = contact.getWorldManifold(null);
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
  return {
    world,
    ground,
    made,
    carriers,
    ends,
    hinges,
    joints,
    springRules,
    pushed,
    rulesOf,
    rulesAt,
    groundOf,
    weigh,
    tune,
  };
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

/** `fine`: with so many times the steps, to see how much they matter. */
export const createMotion = (scene: Scene, fine = 1): Motion => {
  const step = (scene.bodies.length > MANY ? 2 * STEP : STEP) / fine;
  let now = build(scene, step);
  let rest = 0;
  /** the changes of speed over the last tick */
  let gained: Vec2[] = scene.bodies.map(() => new Vec2());
  let ticked = 0;
  let pulling: MouseJoint | null = null;

  const indexOf = (id: string) =>
    scene.bodies.findIndex(({ ids }) => ids.includes(id));

  /** m from the middle of each to the nearest of its edges */
  const inside = scene.bodies.map(({ radius, corners }) =>
    radius !== null
      ? radius / METRE
      : Math.min(
          ...corners.map((a, i) => {
            const b = corners[(i + 1) % corners.length];
            const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
            return Math.abs(a[0] * b[1] - a[1] * b[0]) / long / METRE;
          }),
        ),
  );

  const one = () => {
    let isFast = scene.bodies.length <= MANY;
    now.made.forEach((body, i) => {
      const { radius } = scene.bodies[i];
      // small and fast, it would jump over others, or over a thin floor. To
      // look for that takes long: where many are, only while one needs it
      const way = (body.getLinearVelocity().length() * step) / inside[i];
      body.setBullet(radius !== null && way > 0.5);
      isFast ||= way > 0.25;
      const { drag, forceX, forceY, torque } = now.rulesAt(i);
      if (drag) {
        // what the air takes of the speed in this time, never more than all
        const left = Math.exp((-drag * step) / body.getMass());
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
    now.world.step(step, 4, 1);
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
        one();
        rest -= step;
      }
    },
    tick: (seconds) => {
      const steps = Math.max(1, Math.round(seconds / step));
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
      const index = indexOf(id);
      const fixture =
        index < 0
          ? now.groundOf.get(id)
          : now.made[index].getFixtureList() ?? undefined;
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
        fixture.setSensor(!value);
        return true;
      }
      const number = Number(value);
      rules[rule] = number;
      if (rule === "bounce") {
        fixture.setRestitution(number);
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
          rule === "bounce" || rule === "friction" || rule === "staticFriction"
        );
      }
      const body = now.made[index];
      if (rule === "weight") {
        // said last, it counts
        delete rules.mass;
      }
      if (rule === "mass" || rule === "weight") {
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
        return {
          length: Vec2.distance(a, b),
          force: ticked ? joint.getReactionForce(1 / step).length() : 0,
        };
      }
      const [a, b] = [link.from.at, link.to.at];
      return {
        length: Math.hypot(b[0] - a[0], b[1] - a[1]) / METRE,
        force: now.hinges[[...now.carriers.keys()].indexOf(link)]
          .getReactionForce(1 / step)
          .length(),
      };
    },
    gaps: () => {
      let worst = 0;
      for (const hinge of now.hinges) {
        worst = Math.max(
          worst,
          Vec2.distance(hinge.getAnchorA(), hinge.getAnchorB()),
        );
      }
      for (const joint of now.joints.values()) {
        const long = Vec2.distance(joint.getAnchorA(), joint.getAnchorB());
        if (joint instanceof RopeJoint) {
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
    sound: () =>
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
      now = build(scene, step);
      rest = 0;
      ticked = 0;
      gained = scene.bodies.map(() => new Vec2());
    },
  };
};
