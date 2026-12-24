/**
 * A step is shown rather than told: the thing is put where it should go and
 * made to look as it should then. What is unlike before is the step.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readAnimation } from "./model";
import { createTimeline, middleOfAll } from "./timeline";

import type { Step } from "./model";

type Elements = readonly ExcalidrawElement[];
type XY = readonly [x: number, y: number];

const degrees = (radians: number) => (radians * 180) / Math.PI;
/** the shorter way round */
const turned = (from: number, to: number) => {
  const by = (degrees(to - from) + 540) % 360;
  return (by < 0 ? by + 360 : by) - 180;
};
const round = (value: number) => Math.round(value * 100) / 100;

/** Where it has come to by the steps it has, for the next to go on there. */
export const atTheEnd = (unit: Elements, all: Elements): Elements => {
  const own = unit.find((element) => readAnimation(element).length);
  const pose = own && createTimeline(all)?.pose(own.id, 3600);
  if (!pose) {
    return unit;
  }
  const [x, y] = middleOfAll(unit);
  const [dx, dy] = [pose.middle[0] - x, pose.middle[1] - y];
  return unit.map((element) => ({
    ...element,
    x: element.x + dx,
    y: element.y + dy,
    // a group is turned by its corners: that is left to whoever looks at it
    ...(unit.length === 1 && {
      angle: (element.angle + (pose.angle * Math.PI) / 180) as any,
    }),
  }));
};

/** What was done to it, or null if that is nothing. */
export const differenceOf = (
  before: Elements,
  after: Elements,
): Partial<Step> | null => {
  const [first] = before;
  const now = after.find(({ id }) => id === first?.id);
  if (!first || !now) {
    return null;
  }
  const [from, to] = [middleOfAll(before), middleOfAll(after)];
  const by: XY = [round(to[0] - from[0]), round(to[1] - from[1])];
  const turn = round(turned(first.angle, now.angle));
  const [was, is] = [first, now].map(({ width, height }) =>
    Math.hypot(width, height),
  );
  const scale = was ? round(is / was) : 1;
  const step: Partial<Step> = {
    ...(Math.hypot(...by) >= 1 && { by }),
    ...(Math.abs(turn) >= 1 && { turn }),
    ...(Math.abs(scale - 1) >= 0.02 && { scale }),
    ...(now.opacity !== first.opacity && {
      opacity: round(Math.min(1, now.opacity / (first.opacity || 100))),
    }),
    ...(now.strokeColor !== first.strokeColor && { stroke: now.strokeColor }),
    ...(now.backgroundColor !== first.backgroundColor && {
      fill: now.backgroundColor,
    }),
  };
  return Object.keys(step).length ? step : null;
};
