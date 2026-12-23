import { givesWay } from "./room";

const box = (id: string, left: number, top: number, w = 20, h = 20) => ({
  id,
  left,
  top,
  right: left + w,
  bottom: top + h,
});

/** two words in a line, one below, a title above, and a line beside all */
const title = box("title", 0, 0);
const first = box("first", 0, 50);
const tall = box("tall", 30, 42, 20, 30);
const last = box("last", 60, 52);
const below = box("below", 0, 100);
const margin = box("margin", -30, 0, 2, 200);
const all = [title, first, tall, last, below, margin];

describe("making room", () => {
  it("across: the rest of the line", () => {
    expect([...givesWay(all, tall, "x")]).toEqual(["tall", "last"]);
    expect([...givesWay(all, first, "x")]).toEqual(["first", "tall", "last"]);
  });

  it("down: the whole line and what is below, not what is beside", () => {
    expect([...givesWay(all, last, "y")]).toEqual([
      "first",
      "tall",
      "last",
      "below",
    ]);
    expect([...givesWay(all, below, "y")]).toEqual(["below"]);
  });
});
