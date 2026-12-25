/** A scene on a page, which has an end to the right and one below. */
import { placeWithin } from "./place";
import { isTool } from "./tools";

import type { Sample, SampleThing } from "./samples";

/** what is left free at the edges of a page, in units of the drawing */
export const MARGIN = 24;
const GAP = 12;
/** a text isn't broken into lines shorter than that */
const LEAST = 150;
/** about how wide one is, as a share of its size */
const LETTER = 0.55;

const endOf = ({ x, width = 0, points, text, size = 16 }: SampleThing) =>
  x +
  Math.max(
    width,
    ...(points ?? []).map((point) => point[0]),
    // about as wide as it is written
    LETTER *
      size *
      Math.max(0, ...(text ?? "").split("\n").map((s) => s.length)),
  );
const footOf = ({ y, height = 0, points, size = 16, text }: SampleThing) =>
  y +
  Math.max(
    height,
    ...(points ?? []).map((point) => point[1]),
    text ? 1.25 * size * text.split("\n").length : 0,
  );

/** Broken into lines where it would go on beyond the end. */
const wrapped = (thing: SampleThing, end: number): SampleThing => {
  if (thing.type !== "text" || !thing.text || endOf(thing) <= end) {
    return thing;
  }
  const most = Math.floor((end - thing.x) / (LETTER * (thing.size ?? 16)));
  const lines = [""];
  for (const word of thing.text.split(/\s+/)) {
    const line = lines[lines.length - 1];
    if (line && line.length + 1 + word.length > most) {
      lines.push(word);
    } else {
      lines[lines.length - 1] = line ? `${line} ${word}` : word;
    }
  }
  return { ...thing, text: lines.join("\n") };
};

/**
 * No wider than that: its controls go below what they lay beside. Things that
 * are wider themselves stay as they are, for at another size other numbers
 * would come out.
 */
export const narrowed = (given: Sample, wide: number): Sample => {
  if (given.width <= wide) {
    return given;
  }
  const sample = {
    ...given,
    things: given.things.map((thing) => ({
      ...thing,
      ...given.onPage?.[thing.id],
    })),
  };
  const isPanel = ({ control }: SampleThing) =>
    !!control && !isTool(control.kind as string);
  const width = Math.min(
    sample.width,
    Math.max(
      wide,
      ...sample.things
        .filter((thing) => !isPanel(thing) && thing.type !== "text")
        .map((thing) => endOf(thing) + GAP),
    ),
  );
  const end = width - GAP;
  const start = Math.min(
    ...sample.things.filter((thing) => endOf(thing) <= end).map(({ x }) => x),
  );
  const things = sample.things.map((thing) => {
    if (thing.type !== "text" || end - thing.x >= LEAST) {
      return wrapped(thing, end);
    }
    // there is no room for words where it stands: it goes below
    const {
      width: _,
      height: __,
      ...text
    } = wrapped({ ...thing, x: start }, end);
    const [wide, high] = [endOf(text) - start, footOf(text) - text.y];
    return { ...text, x: width, width: wide, height: high };
  });
  const isBeside = (thing: SampleThing) =>
    (isPanel(thing) || (thing.type === "text" && thing.x >= width)) &&
    endOf(thing) > end;
  const staying = things.filter((thing) => !isBeside(thing));
  const left = Math.min(...staying.map(({ x }) => x));
  // the first place for each that is below the things, beside what is there
  const boxOf = (thing: SampleThing) =>
    [
      thing.x - GAP + 1,
      thing.y - GAP + 1,
      thing.x + (thing.width ?? 0) + GAP - 1,
      thing.y + (thing.height ?? 0) + GAP - 1,
    ] as const;
  const taken = staying.filter(isPanel).map(boxOf);
  const below = Math.max(
    ...staying.filter((thing) => !isPanel(thing)).map(footOf),
  );
  const moved = new Map<SampleThing, SampleThing>();
  for (const thing of things.filter(isBeside)) {
    const { width: own = 0, height: high = 0 } = thing;
    const foot = Math.max(below, ...taken.map((box) => box[3]));
    const [x, y] = placeWithin(
      [Math.max(0, left - GAP), below, width, foot + high + 4 * GAP],
      ...([own, high, taken, GAP] as const),
    );
    const next = { ...thing, x, y };
    moved.set(thing, next);
    taken.push(boxOf(next));
  }
  return {
    ...sample,
    width,
    height: Math.max(sample.height, ...taken.map((box) => box[3] + GAP)),
    things: things.map((thing) => moved.get(thing) ?? thing),
  };
};
