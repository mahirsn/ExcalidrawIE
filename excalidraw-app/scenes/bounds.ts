/** The edges of a scene: what has gone out of them, and walls along them. */
import type { Body, Scene } from "../physics/scene";

/** x, y, width and height */
export type Area = readonly [number, number, number, number];

export const WALLS = "scene-walls";

export const withWalls = (
  scene: Scene | null,
  walls: Area | null | undefined,
): Scene | null => {
  if (!scene?.bodies.length || !walls) {
    return scene;
  }
  const [x, y, width, height] = walls;
  return {
    ...scene,
    grounds: [
      ...scene.grounds,
      {
        id: WALLS,
        points: [
          [x, y],
          [x + width, y],
          [x + width, y + height],
          [x, y + height],
          [x, y],
        ],
        ...{ closed: true, shape: false, rules: {} },
      },
    ],
  };
};

/** from the middle to what is farthest from it */
export const reachOf = ({ radius, corners }: Body) =>
  radius ?? Math.max(...corners.map(([x, y]) => Math.hypot(x, y)));

export const isOutOf = (
  [left, top, width, height]: Area,
  [x, y]: readonly [number, number],
  reach: number,
) =>
  x + reach < left ||
  y + reach < top ||
  x - reach > left + width ||
  y - reach > top + height;

/** What was only thrown up comes back: that isn't lost yet. */
export const isLostFrom = (
  area: Area,
  at: readonly [number, number],
  reach: number,
) => {
  const [left, top, width, height] = area;
  return isOutOf([left, top - height, width, 2 * height], at, reach);
};
