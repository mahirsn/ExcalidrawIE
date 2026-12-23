import { findAll, foldQuery, foldText, joinItems, locate } from "./search";

const item = (str: string, hasEOL = false) => ({ str, hasEOL });

describe("searching the text of a PDF", () => {
  it("ignores case, accents and how blanks are written", () => {
    expect(foldQuery("  Şekil   ÇİZGİ ")).toBe("sekil cizgi");
    expect(foldQuery("ışık IŞIK")).toBe("isik isik");
    expect(foldQuery("e\u0301a\u00adb")).toBe("eab");
  });

  it("knows where the letters came from", () => {
    const { text, from } = foldText("oﬃce  İki");
    expect(text).toBe("office iki");
    expect(from).toEqual([0, 1, 1, 1, 2, 3, 4, 6, 7, 8]);
  });

  it("finds hits that don't overlap", () => {
    expect(findAll("aaaa", "aa")).toEqual([0, 2]);
    expect(findAll("abc", "")).toEqual([]);
    expect(findAll("abc", "x")).toEqual([]);
  });

  it("finds words over several pieces and lines", () => {
    const items = [item("Basit sar"), item("kaç", true), item("periyodu")];
    expect(joinItems(items)).toBe("Basit sarkaç\nperiyodu");
    expect(locate(items, foldQuery("sarkaç periyodu"))).toEqual([
      [
        { item: 0, from: 6, to: 9 },
        { item: 1, from: 0, to: 3 },
        { item: 2, from: 0, to: 8 },
      ],
    ]);
  });

  it("covers a ligature as a whole", () => {
    expect(locate([item("a ﬁn b")], "fin")).toEqual([
      [{ item: 0, from: 2, to: 4 }],
    ]);
  });
});
