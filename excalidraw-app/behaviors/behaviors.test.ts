import type { ExcalidrawElement } from "@excalidraw/element/types";

import { readBehavior, writeBehavior } from "./model";
import { createPlay, middleOf } from "./play";

const box = (id: string, x: number, y: number, behavior?: unknown, more = {}) =>
  ({
    id,
    type: "rectangle",
    x,
    y,
    width: 100,
    height: 40,
    angle: 0,
    groupIds: [],
    ...(behavior !== undefined && { customData: { behavior } }),
    ...more,
  } as unknown as ExcalidrawElement);
const get = (play: ReturnType<typeof createPlay>, id: string) =>
  play.units.find(({ ids }) => ids.includes(id))!;

describe("what a document may say", () => {
  it("is only what is known", () => {
    const read = (behavior: unknown) =>
      readBehavior({ customData: { behavior } });
    expect(read(undefined)).toBe(null);
    expect(read("alert(1)")).toBe(null);
    expect(read({ drag: "yes", run: "alert(1)" })).toBe(null);
    expect(
      read({
        click: [
          { do: "eval", ids: ["a"] },
          { do: "show", ids: ["a", 5, ""], code: "x" },
          { do: "move", ids: ["a"], dx: Infinity, dy: 1e9 },
          { do: "hide" },
          null,
        ],
      })!.click,
    ).toEqual([
      { do: "show", ids: ["a"], dx: 0, dy: 0 },
      { do: "move", ids: ["a"], dx: 0, dy: 1e5 },
    ]);
    expect(read({ drag: true, step: 99 })!.step).toBe(1);
    expect(
      read({ click: Array(500).fill({ do: "reset" }) })!.click.length,
    ).toBe(20);
  });

  it("is written as it was read", () => {
    for (const behavior of [
      { drag: true, step: 2, target: "t" },
      { click: [{ do: "move", ids: ["a"], dx: 5, dy: 0 }], hidden: true },
      { after: 3 },
    ]) {
      expect(
        writeBehavior(readBehavior({ customData: { behavior } })!),
      ).toEqual(behavior);
    }
  });
});

describe("using a drawing", () => {
  const lesson = () =>
    createPlay([
      box("place1", 0, 0),
      box("place2", 200, 0),
      box("exon1", 0, 200, { drag: true, target: "place1" }),
      box("exon2", 200, 200, { drag: true, target: "place2" }),
      box("next", 400, 200, {
        drag: true,
        target: "place1",
        step: 2,
        after: 1,
      }),
      box("end", 400, 0, { after: 2 }),
    ]);

  it("snaps to its place, and comes back from a wrong one", () => {
    const play = lesson();
    const exon = play.at([50, 220], 0)!;
    expect(exon.id).toBe("exon1");
    play.move(exon, 190, -205);
    expect(play.drop(exon)).toBe("wrong");
    expect([exon.dx, exon.dy]).toEqual([0, 0]);
    play.move(exon, 0, -80);
    expect(play.drop(exon)).toBe("free");
    expect(exon.dy).toBe(-80);
    play.move(exon, 20, -190);
    expect(play.drop(exon)).toBe("right");
    expect(middleOf(exon)).toEqual([50, 20]);
    // it stays there
    play.move(exon, 500, 500);
    expect(middleOf(exon)).toEqual([50, 20]);
    expect(play.at([50, 20], 0)).toBe(null);
  });

  it("goes on when a step is done", () => {
    const play = lesson();
    expect(play.at([450, 220], 0)).toBe(null);
    for (const id of ["exon1", "exon2"]) {
      expect(get(play, "next").shown).toBe(false);
      const exon = get(play, id);
      play.move(exon, 0, -200);
      play.drop(exon);
    }
    expect(play.done()).toEqual([1]);
    expect(get(play, "next").shown).toBe(true);
    expect(get(play, "end").shown).toBe(false);
    const next = play.at([450, 220], 0)!;
    play.move(next, -400, -200);
    expect(play.drop(next)).toBe("right");
    expect(play.done()).toEqual([1, 2]);
    expect(get(play, "end").shown).toBe(true);
    play.reset();
    expect(play.done()).toEqual([]);
    expect(get(play, "next").shown).toBe(false);
    expect(get(play, "exon1").dy).toBe(0);
  });

  it("does what a tap says, to groups and their texts too", () => {
    const play = createPlay([
      box("button", 0, 0, {
        click: [
          { do: "toggle", ids: ["a"] },
          { do: "move", ids: ["a", "b", "gone"], dx: 10, dy: 0 },
        ],
      }),
      box("a", 0, 100, { hidden: true }, { groupIds: ["inner", "g"] }),
      box("b", 0, 200, undefined, { groupIds: ["g"] }),
      box("text", 0, 210, undefined, { type: "text", containerId: "b" }),
    ]);
    const group = get(play, "text");
    expect(group.ids).toEqual(["a", "b", "text"]);
    expect(group.shown).toBe(false);
    play.tap(play.at([5, 5], 0)!);
    expect(group.shown).toBe(true);
    // once, though two of it were named
    expect(group.dx).toBe(10);
    play.tap(play.at([5, 5], 0)!);
    expect(group.shown).toBe(false);
  });
});
