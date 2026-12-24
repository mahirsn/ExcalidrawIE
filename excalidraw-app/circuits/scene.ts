/**
 * The drawn things of a scene as a circuit. A box, a circle or a line may be
 * a part; the other lines are wires if they end at one. A part has two ends:
 * those of its longer side, or of the side that wires come to.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { coilOf, fluxThrough, inductanceOf } from "../fields/coil";
import { pointsOf } from "../optics/surfaces";

import { amountOf, readCircuit } from "./model";
import { solve } from "./solve";

import type { Coil, LiveCoil } from "../fields/coil";
import type { Pole } from "../fields/magnets";
import type { Amount, Circuit, PartKind } from "./model";
import type { Branch } from "./solve";

export type XY = readonly [x: number, y: number];

const MOST_PARTS = 60;
const MOST_WIRES = 150;
/** units in a metre */
const METRE = 100;
/** s: what flows just now is reckoned as over such a time */
const MOMENT = 1 / 120;
/** how far from a part, or from the end of another wire, a wire may end */
const NEAR = 14;
/** Ω: a wire has some, so that one can tell what goes through each */
const WIRE = 1e-5;
/** A, from which on a battery is said to be shorted */
const SHORT = 100;
/** units in a second for each ampere, and at most, that the dots go */
const PACE = 60;
const FASTEST = 240;

export type Reading = {
  /** A through it, V between its ends, W that it takes, or gives */
  amperes: number;
  voltage: number;
  watts: number;
  /** Wb, of a coil: through each turn, by magnets */
  flux?: number;
};
/** What magnets there are, and T in the page at a place in m. */
export type Outside = { poles: readonly Pole[]; zoneAt(at: XY): XY };
export type ToldPart = Reading & {
  id: string;
  is: PartKind;
  shorted?: true;
  /** how many wires end at its first and at its second end */
  wires: [number, number];
};
export type Told = {
  parts: ToldPart[];
  /** ends of wires that touch nothing */
  loose: { id: string; at: XY }[];
};
/** what is painted of it */
export type View = {
  /** where something may flow: along the points when `amperes` is over 0 */
  ways: { points: readonly XY[]; amperes: number; shift: number }[];
  parts: (Reading & {
    id: string;
    is: PartKind;
    /** its first end, for a battery the negative one, and its second */
    ends: readonly [XY, XY];
    middle: XY;
    size: number;
    /** of a coil: across its axis */
    wide: number;
    closed: boolean;
    shorted: boolean;
    hasText: boolean;
  })[];
};
export type CircuitPlay = {
  /** `seconds` later; begins anew when the scene did */
  tick(seconds: number, steps: number): void;
  read(id: string): Reading | null;
  isClosed(id: string): boolean;
  /** the switch there, if there is one */
  switchAt(point: XY, miss: number): string | null;
  flip(id: string): void;
  view(): View;
  tell(): Told;
  /** what flows in the coils, for what is near them */
  coils(): LiveCoil[];
};

type Part = {
  element: ExcalidrawElement;
  circuit: Circuit;
  ends: [XY, XY];
  middle: XY;
  wires: [number, number];
  /** V at a capacitor and A into it, one step ago */
  held: number;
  into: number;
  /** A one step before that */
  before: number;
  coil: (Coil & { long: number }) | null;
  /** Wb through it, now and in the last steps */
  fluxes: number[];
};
type Way = { from: number; to: number; points: XY[]; shift: number };

const SAME = [1, 0, 0, 1, 0, 0] as const;
const farOf = ([ax, ay]: XY, [bx, by]: XY) => Math.hypot(bx - ax, by - ay);

export const isWire = ({ type, customData }: ExcalidrawElement) =>
  (type === "line" || type === "arrow") &&
  !["circuit", "wave", "optics", "physics", "animation", "behavior"].some(
    (key) => customData?.[key],
  ) &&
  !customData?.controlShape;

/** The nearest place on a line: how far off, and how far along it. */
const nearestOn = (points: readonly XY[], [x, y]: XY) => {
  let best = { far: Infinity, along: 0 };
  let before = 0;
  for (let i = 1; i < points.length; i++) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    const long = farOf(points[i - 1], points[i]);
    const share = long
      ? Math.min(
          1,
          Math.max(
            0,
            ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long ** 2,
          ),
        )
      : 0;
    const far = Math.hypot(
      ax + (bx - ax) * share - x,
      ay + (by - ay) * share - y,
    );
    if (far < best.far) {
      best = { far, along: before + long * share };
    }
    before += long;
  }
  return best;
};
/** A piece of a line, from and to so far along it. */
const cut = (points: readonly XY[], from: number, to: number): XY[] => {
  const piece: XY[] = [];
  let before = 0;
  const at = (i: number, along: number): XY => {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    const share = (along - before) / (farOf(points[i - 1], points[i]) || 1);
    return [ax + (bx - ax) * share, ay + (by - ay) * share];
  };
  for (let i = 1; i < points.length; i++) {
    const after = before + farOf(points[i - 1], points[i]);
    if (!piece.length && from <= after) {
      piece.push(at(i, from));
    }
    if (piece.length) {
      if (to <= after) {
        piece.push(at(i, to));
        break;
      }
      piece.push(points[i]);
    }
    before = after;
  }
  return piece;
};

export const createCircuit = (
  things: readonly ExcalidrawElement[],
  /** what was set of it since it was drawn */
  setOf: (id: string) => Partial<Record<Amount, number>> | undefined,
  outside: () => Outside | null = () => null,
): CircuitPlay | null => {
  const given = things
    .flatMap((element) => {
      const circuit = readCircuit(element);
      return circuit ? [{ element, circuit }] : [];
    })
    .slice(0, MOST_PARTS);
  if (!given.length) {
    return null;
  }

  // ---- what touches what ----

  const lines = things
    .filter(isWire)
    .slice(0, MOST_WIRES)
    .map((element) => ({
      element,
      points: pointsOf(element, SAME as any) as XY[],
    }))
    .filter(({ points }) => points.length > 1);
  type Touch = { line: number; end: 0 | 1 };
  const touches: { part: number; at: XY; touch: Touch }[] = [];
  const isTaken = new Set<string>();
  const inside = ({ element }: { element: ExcalidrawElement }, [x, y]: XY) => {
    const { angle, width, height } = element;
    const [dx, dy] = [x - element.x - width / 2, y - element.y - height / 2];
    return [
      dx * Math.cos(angle) + dy * Math.sin(angle),
      dy * Math.cos(angle) - dx * Math.sin(angle),
    ] as const;
  };
  const endsOfLine = (element: ExcalidrawElement) => {
    const points = pointsOf(element, SAME as any) as XY[];
    return [points[0], points[points.length - 1]] as [XY, XY];
  };
  lines.forEach(({ points }, line) => {
    ([0, 1] as const).forEach((end) => {
      const at = end ? points[points.length - 1] : points[0];
      let best = { part: -1, off: Infinity };
      given.forEach((one, part) => {
        const { element } = one;
        let off: number;
        if ("points" in element) {
          off = Math.min(...endsOfLine(element).map((own) => farOf(own, at)));
        } else {
          const [x, y] = inside(one, at);
          off = Math.hypot(
            Math.max(0, Math.abs(x) - element.width / 2),
            Math.max(0, Math.abs(y) - element.height / 2),
          );
        }
        if (off <= NEAR && off < best.off) {
          best = { part, off };
        }
      });
      if (best.part >= 0) {
        touches.push({ part: best.part, at, touch: { line, end } });
        isTaken.add(`${line}:${end}`);
      }
    });
  });
  /** `wide`: across its axis, in units */
  const wound = (is: PartKind, ends: [XY, XY], wide: number) => {
    if (is !== "coil") {
      return null;
    }
    const [a, b] = ends.map(([x, y]): XY => [x / METRE, y / METRE]);
    const long = farOf(a, b);
    return { ...coilOf([a, b], wide / 2 / METRE), long };
  };
  const parts: Part[] = given.map((one, i) => {
    const { element, circuit } = one;
    const rest = { circuit, element, held: 0, into: 0, before: 0, fluxes: [] };
    if ("points" in element) {
      const ends = endsOfLine(element);
      const middle: XY = [
        (ends[0][0] + ends[1][0]) / 2,
        (ends[0][1] + ends[1][1]) / 2,
      ];
      const coil = wound(circuit.is, ends, farOf(...ends) / 2);
      return { ...rest, ends, middle, coil, wires: [0, 0] };
    }
    const { x, y, width, height, angle } = element;
    const own = touches
      .filter(({ part }) => part === i)
      .map(({ at }) => inside(one, at));
    const spread = (axis: 0 | 1) =>
      own.length > 1
        ? (Math.max(...own.map((at) => at[axis])) -
            Math.min(...own.map((at) => at[axis]))) /
          (axis ? height : width)
        : 0;
    const isUpright =
      Math.max(width, height) > 1.6 * Math.min(width, height)
        ? height > width
        : spread(1) > spread(0);
    const middle: XY = [x + width / 2, y + height / 2];
    // from left to right, or from below to above
    const [dx, dy] = isUpright ? [0, -height / 2] : [width / 2, 0];
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const far: XY = [dx * cos - dy * sin, dx * sin + dy * cos];
    const ends: [XY, XY] = [
      [middle[0] - far[0], middle[1] - far[1]],
      [middle[0] + far[0], middle[1] + far[1]],
    ];
    const coil = wound(circuit.is, ends, isUpright ? width : height);
    return { ...rest, middle, ends, coil, wires: [0, 0] };
  });

  // ---- places that are one ----

  let count = 2 * parts.length;
  const same: number[] = Array.from({ length: count }, (_, i) => i);
  const one = (i: number): number => (same[i] === i ? i : one(same[i]));
  const ends: [number, number][] = lines.map(() => [-1, -1]);
  for (const { part, at, touch } of touches) {
    const [first, second] = parts[part].ends;
    const end = farOf(at, first) <= farOf(at, second) ? 0 : 1;
    parts[part].wires[end]++;
    ends[touch.line][touch.end] = 2 * part + end;
  }
  const endOf = (line: number, end: 0 | 1) => {
    const { points } = lines[line];
    return end ? points[points.length - 1] : points[0];
  };
  const free: { line: number; end: 0 | 1; place: number }[] = [];
  lines.forEach((_, line) => {
    ([0, 1] as const).forEach((end) => {
      if (!isTaken.has(`${line}:${end}`)) {
        same.push(count);
        ends[line][end] = count;
        free.push({ line, end, place: count });
        count++;
      }
    });
  });
  const joined = new Set<number>();
  /** places in the middle of a wire where another one ends */
  const stops = lines.map(({ points }, line) => [
    { along: 0, place: ends[line][0] },
    {
      along: points.reduce(
        (sum, point, i) => sum + (i ? farOf(points[i - 1], point) : 0),
        0,
      ),
      place: ends[line][1],
    },
  ]);
  /** Joins a place to every wire that goes by there. */
  const join = (at: XY, place: number, line = -1) => {
    let isMet = false;
    lines.forEach(({ points }, other) => {
      if (other === line) {
        return;
      }
      const last = stops[other][1].along;
      const { far, along } = nearestOn(points, at);
      if (far > NEAR) {
        return;
      }
      isMet = true;
      joined.add(place);
      if (along < NEAR || along > last - NEAR) {
        const met = ends[other][along < NEAR ? 0 : 1];
        joined.add(met);
        same[one(place)] = one(met);
      } else {
        stops[other].push({ along, place });
      }
    });
    return isMet;
  };
  for (const { line, end, place } of free) {
    join(endOf(line, end), place, line);
  }
  // a part may end on the middle of a wire, too
  parts.forEach((part, i) => {
    ([0, 1] as const).forEach((end) => {
      if (!part.wires[end] && join(part.ends[end], 2 * i + end)) {
        part.wires[end]++;
      }
    });
  });
  // parts that touch each other need no wire between them
  parts.forEach((part, i) => {
    parts.slice(0, i).forEach((other, k) => {
      ([0, 1] as const).forEach((a) => {
        ([0, 1] as const).forEach((b) => {
          if (farOf(part.ends[a], other.ends[b]) <= NEAR) {
            same[one(2 * i + a)] = one(2 * k + b);
            part.wires[a]++;
            other.wires[b]++;
          }
        });
      });
    });
  });
  const ways: Way[] = stops.flatMap((all, line) => {
    const sorted = [...all].sort((a, b) => a.along - b.along);
    return sorted.slice(1).flatMap(({ along, place }, i): Way[] => {
      const [from, to] = [one(sorted[i].place), one(place)];
      const points = cut(lines[line].points, sorted[i].along, along);
      return from === to ? [] : [{ from, to, points, shift: 0 }];
    });
  });

  // ---- what flows ----

  const flipped = new Map<string, number>();
  let shifts = parts.map(() => 0);
  let volts: Float64Array = new Float64Array(count);
  let islands: number[] = [];
  let branches: Branch[] = [];
  let known = "";
  let last = 0;
  /** steps since something was changed: the first ones are careful */
  let calm = 0;
  const nowOf = (part: Part): Circuit => ({
    ...part.circuit,
    ...(flipped.has(part.element.id) && {
      closed: flipped.get(part.element.id),
    }),
    ...setOf(part.element.id),
  });
  const isStoring = parts.some(({ circuit }) =>
    ["capacitor", "coil"].includes(circuit.is),
  );
  /** turns of each source of alternating current since the beginning */
  let phases = parts.map(() => 0);
  /** What goes through the coils now, for those that ask how it changes. */
  const lookOutside = () => {
    const now = parts.some(({ coil }) => coil) && outside();
    if (now) {
      for (const { coil, fluxes } of parts) {
        if (coil) {
          const { axis, radius, rings } = coil;
          const [bx, by] = now.zoneAt(rings[rings.length >> 1]);
          const area = Math.PI * radius ** 2;
          fluxes.unshift(
            fluxThrough(coil, now.poles) + (bx * axis[0] + by * axis[1]) * area,
          );
          fluxes.length = Math.min(3, fluxes.length);
        }
      }
    }
  };
  /** By how much what was measured last three times grows in a second. */
  const growth = ([now, last, first]: readonly number[], seconds: number) =>
    last === undefined
      ? 0
      : first === undefined
      ? (now - last) / seconds
      : (3 * now - 4 * last + first) / (2 * seconds);

  /** `seconds` 0: as it is at this moment, a capacitor keeps its voltage */
  const reckon = (seconds: number) => {
    branches = [
      ...parts.map((part, i): Branch => {
        const now = nowOf(part);
        const [from, to] = [one(2 * i), one(2 * i + 1)];
        const through = (ohms: number, voltage = 0): Branch => {
          const conductance = 1 / (ohms + WIRE);
          return { from, to, conductance, drive: conductance * voltage };
        };
        switch (now.is) {
          case "battery":
            return through(
              amountOf(now, "inner"),
              amountOf(now, "volts") * Math.cos(2 * Math.PI * phases[i]),
            );
          case "resistor":
          case "lamp":
            return through(amountOf(now, "ohms") - WIRE);
          case "switch":
            return amountOf(now, "closed") >= 0.5
              ? through(0)
              : { from, to, conductance: 0, drive: 0 };
          case "voltmeter":
            return { from, to, conductance: 0, drive: 0 };
          case "ammeter":
            return through(0);
          case "coil": {
            const turns = amountOf(now, "turns");
            const { radius, long } = part.coil!;
            const henries =
              amountOf(now, "henries") || inductanceOf(turns, radius, long);
            // by what was twice before, but not right after a jump
            const slow = henries / (seconds || MOMENT);
            const [share, had] =
              calm < 2 || !seconds
                ? [1, part.into]
                : [1.5, 2 * part.into - part.before / 2];
            const conductance =
              1 / (amountOf(now, "ohms") + WIRE + share * slow);
            const pushed = turns * growth(part.fluxes, seconds || MOMENT);
            const drive = conductance * (slow * had - pushed);
            return { from, to, conductance, drive };
          }
          default: {
            // a capacitor
            if (!seconds) {
              return through(0, -part.held);
            }
            // by the trapezoidal rule, but not right after a jump
            const by = calm < 2 ? 1 : 2;
            const conductance = (by * amountOf(now, "farads")) / seconds;
            return {
              ...{ from, to, conductance },
              drive: -conductance * part.held - (by === 2 ? part.into : 0),
            };
          }
        }
      }),
      ...ways.map(({ from, to }) => ({
        ...{ from, to, conductance: 1 / WIRE, drive: 0 },
      })),
    ];
    ({ volts, islands } = solve(count, branches));
  };
  const flowOf = ({ from, to, conductance, drive }: Branch) =>
    conductance * (volts[from] - volts[to]) + drive;
  const settle = () => {
    const key = JSON.stringify(parts.map(nowOf));
    if (key !== known) {
      known = key;
      calm = 0;
      reckon(0);
    }
  };
  const readingOf = (i: number): Reading => {
    const { is } = parts[i].circuit;
    const { from, to } = branches[i];
    const flow = flowOf(branches[i]);
    const across = volts[from] - volts[to];
    const isApart = islands[from] !== islands[to];
    switch (is) {
      case "battery":
        return { amperes: flow, voltage: -across, watts: -flow * across };
      case "coil":
        return {
          ...{ amperes: flow, voltage: across, watts: flow * across },
          flux: parts[i].fluxes[0] ?? 0,
        };
      case "capacitor":
        return { amperes: flow, voltage: across, watts: flow * across };
      case "voltmeter":
        return {
          ...{ amperes: 0, watts: 0 },
          // between two that don't hang together there is no voltage
          voltage: isApart ? NaN : -across,
        };
      default:
        return {
          amperes: Math.abs(flow),
          voltage: isApart ? NaN : Math.abs(across),
          watts: isApart ? 0 : Math.abs(flow * across),
        };
    }
  };
  const indexOf = (id: string) =>
    parts.findIndex(({ element }) => element.id === id);
  const isShorted = (i: number) =>
    parts[i].circuit.is === "battery" && Math.abs(flowOf(branches[i])) > SHORT;
  const paceOf = (flow: number) =>
    Math.max(-FASTEST, Math.min(FASTEST, flow * PACE));

  return {
    tick: (seconds, steps) => {
      if (steps !== last + 1) {
        flipped.clear();
        shifts = parts.map(() => 0);
        ways.forEach((way) => {
          way.shift = 0;
        });
        parts.forEach((part) => {
          part.held = 0;
          part.into = 0;
          part.before = 0;
          part.fluxes = [];
        });
        phases = parts.map(() => 0);
        known = "";
      }
      last = steps;
      settle();
      let isAlternating = false;
      phases = phases.map((phase, i) => {
        const now = nowOf(parts[i]);
        const hertz = now.is === "battery" ? amountOf(now, "hertz") : 0;
        isAlternating ||= hertz > 0;
        return phase + hertz * seconds;
      });
      if (isStoring || isAlternating) {
        lookOutside();
        reckon(seconds);
        calm++;
        parts.forEach((part, i) => {
          if (part.circuit.is === "capacitor" || part.coil) {
            part.before = part.into;
            part.into = flowOf(branches[i]);
            part.held = volts[branches[i].from] - volts[branches[i].to];
          }
        });
      }
      shifts = shifts.map(
        (shift, i) => shift + paceOf(flowOf(branches[i])) * seconds,
      );
      ways.forEach((way, i) => {
        way.shift += paceOf(flowOf(branches[parts.length + i])) * seconds;
      });
    },
    read: (id) => {
      settle();
      const i = indexOf(id);
      return i < 0 ? null : readingOf(i);
    },
    isClosed: (id) => {
      const part = parts[indexOf(id)];
      return !!part && amountOf(nowOf(part), "closed") >= 0.5;
    },
    switchAt: (point, miss) =>
      parts.find(({ element, circuit, middle, ends: [a, b] }) => {
        if (circuit.is !== "switch") {
          return false;
        }
        if ("points" in element) {
          return nearestOn([a, middle, b], point).far <= Math.max(12, miss);
        }
        const [x, y] = inside({ element }, point);
        return (
          Math.abs(x) <= element.width / 2 + miss &&
          Math.abs(y) <= element.height / 2 + miss
        );
      })?.element.id ?? null,
    flip: (id) => {
      const part = parts[indexOf(id)];
      if (part) {
        flipped.set(id, amountOf(nowOf(part), "closed") >= 0.5 ? 0 : 1);
      }
    },
    view: () => {
      settle();
      return {
        ways: [
          ...parts.map(({ ends: own }, i) => ({
            points: own,
            amperes: flowOf(branches[i]),
            shift: shifts[i],
          })),
          ...ways.map(({ points, shift }, i) => ({
            ...{ points, shift },
            amperes: flowOf(branches[parts.length + i]),
          })),
        ],
        parts: parts.map((part, i) => ({
          ...readingOf(i),
          ...{ id: part.element.id, is: part.circuit.is },
          ...{ ends: part.ends, middle: part.middle },
          size:
            "points" in part.element
              ? 40
              : Math.min(part.element.width, part.element.height),
          wide: part.coil ? part.coil.radius * 2 * METRE : 0,
          closed: amountOf(nowOf(part), "closed") >= 0.5,
          shorted: isShorted(i),
          hasText: !!part.element.boundElements?.some(
            ({ type }) => type === "text",
          ),
        })),
      };
    },
    coils: () =>
      parts.flatMap((part, i) => {
        const { coil, into } = part;
        if (!coil) {
          return [];
        }
        const turns = amountOf(nowOf(part), "turns");
        return [{ ...coil, flow: into * turns }];
      }),
    tell: () => {
      settle();
      return {
        parts: parts.map(({ element, circuit, wires }, i) => ({
          ...{ id: element.id, is: circuit.is, wires },
          ...readingOf(i),
          ...(isShorted(i) && { shorted: true as const }),
        })),
        loose: free
          .filter(({ place }) => !joined.has(place))
          .map(({ line, end }) => ({
            id: lines[line].element.id,
            at: endOf(line, end),
          })),
      };
    },
  };
};
