/**
 * How pages glide on when let go: the curve Android's lists follow, slowed
 * down as much as in Samsung Notes (measured there, see docs). Speeds and
 * ways are in pixels of the device.
 */

/** how strongly it is braked */
const BRAKE = 3113.4;
/** where the curve goes from slowing to stopping */
const INFLEXION = 0.35;
const DECELERATION = Math.log(0.78) / Math.log(0.9);

export type Glide = {
  /** in ms */
  duration: number;
  distance: number;
};

export const glideOf = (pixelsPerSecond: number): Glide => {
  const speed = Math.abs(pixelsPerSecond);
  if (!speed) {
    return { duration: 0, distance: 0 };
  }
  const slowing = Math.log((INFLEXION * speed) / BRAKE);
  const rest = DECELERATION - 1;
  return {
    duration: 1000 * Math.exp(slowing / rest),
    distance: BRAKE * Math.exp((DECELERATION / rest) * slowing),
  };
};

/** a cubic from 0 to 1 with these two inner heights */
const cubic = (t: number, first: number, second: number) =>
  3 * t * (1 - t) * ((1 - t) * first + t * second) + t ** 3;

/** Which share of the way is behind after a share of the time. */
export const glideAt = (time: number) => {
  if (time <= 0) {
    return 0;
  }
  if (time >= 1) {
    return 1;
  }
  let [low, high] = [0, 1];
  for (let i = 0; i < 20; i++) {
    const t = (low + high) / 2;
    if (cubic(t, INFLEXION / 2, INFLEXION) < time) {
      low = t;
    } else {
      high = t;
    }
  }
  return cubic((low + high) / 2, 0.5, 1);
};
