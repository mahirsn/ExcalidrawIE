/**
 * The laws of motion, by Planck. Nothing outside of this file knows of it:
 * another engine could take its place.
 */
import { Circle, RevoluteJoint, Vec2, World } from "../pages/planck";

import type { Pendulum } from "./pendulum";

/** units of the drawing in a metre */
export const METRE = 100;
const GRAVITY = 9.81;
/** a frame of 1/60 s in 16 parts: fewer lose the energy of the swing */
const STEP = 1 / 960;
/** after a pause of the browser it goes on where it was */
const LONGEST = 0.05;

export type Swing = {
  /** how far it has turned from where it was drawn, clockwise */
  readonly angle: number;
  readonly speed: number;
  advance(seconds: number): void;
  /** Puts it somewhere, with a speed. */
  set(angle: number, speed: number): void;
};

export const createSwing = ({
  pivot,
  ball,
  radius,
}: Pick<Pendulum, "pivot" | "ball" | "radius">): Swing => {
  const world = new World({ gravity: new Vec2(0, GRAVITY), allowSleep: false });
  const ground = world.createBody();
  // it lies at the pivot, and the ball away from it: they turn as one
  const body = world.createDynamicBody({ position: new Vec2(0, 0) });
  body.createFixture(
    new Circle(
      new Vec2((ball[0] - pivot[0]) / METRE, (ball[1] - pivot[1]) / METRE),
      radius / METRE,
    ),
    { density: 1 },
  );
  world.createJoint(new RevoluteJoint({}, ground, body, new Vec2(0, 0)));

  let rest = 0;
  return {
    get angle() {
      return body.getAngle();
    },
    get speed() {
      return body.getAngularVelocity();
    },
    advance: (seconds) => {
      rest += Math.min(LONGEST, seconds);
      while (rest >= STEP) {
        world.step(STEP, 8, 3);
        rest -= STEP;
      }
    },
    set: (angle, speed) => {
      body.setTransform(new Vec2(0, 0), angle);
      body.setAngularVelocity(speed);
      // the middle of the ball goes along
      const middle = body.getWorldCenter();
      body.setLinearVelocity(new Vec2(-speed * middle.y, speed * middle.x));
      rest = 0;
    },
  };
};
