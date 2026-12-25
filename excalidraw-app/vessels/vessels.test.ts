import type { ExcalidrawElement } from "@excalidraw/element/types";

import { createSession } from "../scenes/session";

import { flow, pressureOf, R, sum } from "./flow";
import { createVessels } from "./scene";

import type { Session } from "../scenes/session";
import type { Node } from "./flow";

const drawn = (
  id: string,
  type: string,
  [x, y, width, height]: readonly number[],
  customData: Record<string, unknown> = {},
) =>
  ({
    ...{ id, type, x, y, width, height, customData },
    ...{ angle: 0, isDeleted: false, groupIds: [], boundElements: null },
    ...{ strokeColor: "#1e1e1e", backgroundColor: "transparent" },
    ...{ frameId: null, locked: false, roundness: null },
    ...(type === "line" && {
      points: [
        [0, 0],
        [width, height],
      ],
    }),
  } as unknown as ExcalidrawElement);
const run = (session: Session, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) {
    session.tick();
  }
};
const node = (volume: number, ...moles: number[]): Node => ({
  ...{ volume, temperature: 293.15, moles },
});

describe("gases between vessels", () => {
  it("loses nothing, whatever the steps and the volumes", () => {
    const nodes = [node(10, 2, 0), node(0, 0, 0), node(3, 0, 1), node(7, 0, 0)];
    const links = [
      { a: 0, b: 1, lets: 0.01, mixes: 0.1 },
      { a: 1, b: 2, lets: 0.01, mixes: 0.1 },
      { a: 3, b: 1, lets: 0.02, mixes: 0.1 },
    ];
    for (const seconds of [0.001, 0.1, 10, 1000]) {
      flow(nodes, links, seconds);
      for (const k of [0, 1]) {
        expect(sum(nodes.map(({ moles }) => moles[k]))).toBeCloseTo(2 - k, 10);
      }
      expect(nodes.every(({ moles }) => moles.every((n) => n > -1e-12))).toBe(
        true,
      );
    }
    const even = (3 * R * 293.15) / 20;
    for (const i of [0, 2, 3]) {
      expect(pressureOf(nodes[i])).toBeCloseTo(even, 2);
      expect(nodes[i].moles[1] / sum(nodes[i].moles)).toBeCloseTo(1 / 3, 2);
    }
  });
});

/** Two circles and a line between them, as somebody draws them. */
const pair = (
  one: Record<string, unknown>,
  other: Record<string, unknown>,
  pipe: Record<string, unknown> = {},
) => [
  drawn("A", "ellipse", [0, 0, 200, 200], one),
  drawn("B", "ellipse", [400, 0, 200, 200], other),
  drawn("pipe", "line", [195, 100, 210, 0], {
    vessel: { is: "pipe", ...pipe },
  }),
];
const AIR = { matter: { of: "air" } };

describe("two drawn vessels", () => {
  it("halve the pressure when the volume doubles", () => {
    const session = createSession(pair(AIR, {}));
    const now = (id: string) => session.vessels!.read(id)!;
    run(session, 3);
    expect(now("A").pressure).toBeCloseTo(101.325, 9);
    expect(now("B").pressure).toBe(0);
    session.vessels!.flip("pipe");
    session.played();
    run(session, 15);
    expect(now("A").pressure).toBeCloseTo(101.325 / 2, 3);
    expect(now("B").pressure).toBeCloseTo(101.325 / 2, 3);
    // they stay where they are
    expect(session.state().bodies).toHaveLength(0);
  });

  it("know a volume that somebody said, also of the pipe", () => {
    const session = createSession(
      pair(
        { ...AIR, vessel: { is: "vessel", volume: 2, pressure: 300 } },
        { vessel: { is: "vessel", volume: 3, pressure: 0 } },
        { open: 1, volume: 1 },
      ),
    );
    run(session, 20);
    // the pipe is as full as what it begins at
    expect(session.vessels!.read("B")!.pressure).toBeCloseTo((300 * 3) / 6, 2);
  });

  it("mix their gases, any gases", () => {
    const session = createSession(
      pair(
        { matter: { of: "He" } },
        { matter: { name: "X", state: "gas", molar: 50 } },
        { open: 1 },
      ),
    );
    run(session, 40);
    const [a] = session.vessels!.tell();
    expect(a.pressure).toBeCloseTo(101.325, 6);
    expect(a.of.He).toBeCloseTo(0.5, 3);
    expect(a.of.X).toBeCloseTo(0.5, 3);
  });

  it("rise in pressure with their warmth and with less room", () => {
    const things = [
      ...pair(AIR, {}),
      ...["volume", "vesselTemperature"].map((property, i) =>
        drawn(property, "rectangle", [0, 400 + 100 * i, 200, 60], {
          control: {
            ...{ kind: "slider", name: property, label: property },
            ...{ value: i ? 293.15 : 314, min: 1, max: 1000, step: 0 },
            bindings: [{ to: [{ of: "A", property }] }],
          },
        }),
      ),
    ];
    const session = createSession(things);
    run(session, 1);
    const before = session.vessels!.read("A")!.pressure;
    session.set("volume", 157);
    session.set("vesselTemperature", 586.3);
    run(session, 1);
    expect(session.vessels!.read("A")!.pressure / before).toBeCloseTo(4, 6);
  });
});

describe("vessels among other things", () => {
  it("say nothing of what is none", () => {
    const session = createSession([
      ...pair(AIR, {}),
      drawn("box", "rectangle", [0, 600, 50, 50]),
    ]);
    run(session, 0.1);
    expect(session.vessels!.read("box")).toBeNull();
    expect(session.vessels!.read("B")).not.toBeNull();
  });

  it("press a gas together, but never to nothing", () => {
    const slider = drawn("volume", "rectangle", [0, 400, 200, 60], {
      control: {
        ...{ kind: "slider", name: "volume", label: "volume", value: 1 },
        ...{ min: 0, max: 10, step: 0 },
        bindings: [{ to: [{ of: "A", property: "volume" }] }],
      },
    });
    const session = createSession([
      drawn("A", "ellipse", [0, 0, 200, 200], {
        ...AIR,
        vessel: { is: "vessel", volume: 1 },
      }),
      slider,
    ]);
    run(session, 0.1);
    session.set("volume", 0);
    run(session, 0.1);
    const { pressure, volume, moles } = session.vessels!.read("A")!;
    expect(volume).toBeGreaterThan(0);
    expect(pressure * volume).toBeCloseTo(moles * R * 293.15, 6);
  });

  it("hear a switch again after a tap", () => {
    const session = createSession([
      ...pair(AIR, {}),
      drawn("switch", "rectangle", [0, 400, 200, 60], {
        control: {
          ...{ kind: "toggle", name: "switch", label: "switch", value: false },
          bindings: [{ to: [{ of: "pipe", property: "valve" }] }],
        },
      }),
    ]);
    run(session, 0.1);
    session.vessels!.flip("pipe");
    run(session, 0.1);
    expect(session.vessels!.isOpen("pipe")).toBe(true);
    session.set("switch", true);
    run(session, 0.1);
    session.set("switch", false);
    run(session, 0.1);
    expect(session.vessels!.isOpen("pipe")).toBe(false);
  });

  it("don't mind a pipe that is only a point", () => {
    const point = drawn("p", "line", [100, 100, 0, 0], {
      vessel: { is: "pipe" },
    }) as any;
    expect(() =>
      createSession([...pair(AIR, {}), { ...point, points: [[0, 0]] }]),
    ).not.toThrow();
  });
});

describe("vessels at their limits", () => {
  const round = (id: string, x: number, vessel?: object) =>
    drawn(id, "ellipse", [x, 0, 100, 100], vessel && { vessel });
  const pipe = drawn("pipe", "line", [100, 50, 100, 0], {
    vessel: { is: "pipe", open: 1 },
  });
  /** What somebody sets while it goes on. */
  const played = (things: ExcalidrawElement[]) => {
    const set: Record<string, Record<string, number>> = {};
    const vessels = createVessels(things, (id) => set[id])!;
    let steps = 0;
    return {
      set,
      read: (id: string) => vessels.read(id)!,
      moles: () => vessels.read("a")!.moles + vessels.read("b")!.moles,
      go: (count: number) => {
        for (let i = 0; i < count; i++) {
          vessels.tick(1 / 120, ++steps);
        }
      },
    };
  };

  it("never leave a gas without a place, open to each other or not", () => {
    const all = played([
      round("a", 0, { is: "vessel", volume: 100, pressure: 100 }),
      round("b", 200, { is: "vessel", volume: 50, pressure: 0 }),
      pipe,
    ]);
    all.go(2);
    const before = all.moles();
    expect(before).toBeCloseTo(10_000 / (R * 293.15), 6);
    all.set.a = { volume: 0 };
    all.set.b = { volume: 0 };
    all.go(10);
    expect(all.moles()).toBeCloseTo(before, 9);
    for (const { pressure, volume, moles, temperature } of [
      all.read("a"),
      all.read("b"),
    ]) {
      expect(volume).toBeGreaterThan(0);
      expect((pressure * volume) / (moles * R * temperature)).toBeCloseTo(1, 6);
    }
  });

  it("are filled with air where nobody said with what", () => {
    const all = played([round("a", 0), round("b", 200), pipe]);
    all.go(1);
    expect(all.moles()).toBe(0);
    all.set.a = { pressure: 200 };
    all.go(2);
    const litres = (Math.PI / 4) * 100;
    expect(all.moles()).toBeCloseTo((200 * litres) / (R * 293.15), 6);
  });

  it("may be more than forty", () => {
    const all = played(
      Array.from({ length: 60 }, (_, i) =>
        round(`v${i}`, i * 200, { is: "vessel" }),
      ),
    );
    all.go(2);
    expect(all.read("v59").pressure).toBeCloseTo(101.325, 6);
  });
});
