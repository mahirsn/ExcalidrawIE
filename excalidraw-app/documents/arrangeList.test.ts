import { arrangeList } from "./arrangeList";

const now = new Date(2026, 11, 23, 9).getTime();
const at = (...day: [number, number, number, number?]) =>
  new Date(...day).getTime();
const note = (title: string, updatedAt: number, favorite = false) => ({
  title,
  favorite,
  updatedAt,
  openedAt: -updatedAt,
  createdAt: updatedAt,
});
const notes = [
  note("old", at(2026, 10, 2), true),
  note("night", at(2026, 11, 22, 23)),
  note("new", at(2026, 11, 23, 0)),
  note("older", at(2026, 10, 1)),
  note("week", at(2026, 11, 17)),
  note("month", at(2026, 11, 16, 23)),
  note("last year", at(2025, 10, 1)),
];
const show = (...args: Parameters<typeof arrangeList>) =>
  arrangeList(...args).map(({ of, items }) => [
    of,
    items.map(({ title }) => title).join(),
  ]);
const plain = { pinned: false, grouped: false };

describe("the list of notes", () => {
  it("is in the order asked for", () => {
    expect(show(notes, "updated", plain, now)).toEqual([
      [null, "new,night,week,month,old,older,last year"],
    ]);
    expect(show(notes, "opened", plain, now)[0][1]).toMatch(/^last year,/);
    expect(
      show([note("Ders 10", 1), note("Ders 9", 2)], "title", plain, now),
    ).toEqual([[null, "Ders 9,Ders 10"]]);
    expect(show([], "updated", { pinned: true, grouped: true })).toEqual([]);
  });

  it("keeps favourites on top", () => {
    expect(
      show(notes, "updated", { pinned: true, grouped: false }, now)[0][1],
    ).toMatch(/^old,new,/);
  });

  it("is in groups of days, then of months", () => {
    expect(
      show(notes, "updated", { pinned: false, grouped: true }, now),
    ).toEqual([
      ["today", "new"],
      ["yesterday", "night"],
      ["week", "week"],
      [at(2026, 11, 1), "month"],
      [at(2026, 10, 1), "old,older"],
      [at(2025, 10, 1), "last year"],
    ]);
    const both = show(notes, "updated", { pinned: true, grouped: true }, now);
    expect(both[0]).toEqual(["favorites", "old"]);
    expect(both[5]).toEqual([at(2026, 10, 1), "older"]);
  });
});
