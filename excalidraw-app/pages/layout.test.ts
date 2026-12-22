import type { ExcalidrawElement } from "@excalidraw/element/types";

import { layoutPages, PAGE_GAP, PAGE_HEIGHT, PAGE_WIDTH } from "./layout";
import { createPages, readRecord } from "./record";

import type { PageRecord } from "./record";

const origin = { x: 0, y: 0 };
const pdf = (number: number): PageRecord => ({
  background: { kind: "pdf", asset: "a", number, rotation: 0 },
  bookmark: false,
});
const at = (y: number, height: number, record: PageRecord) => ({
  x: 0,
  y,
  width: PAGE_WIDTH,
  height,
  ...record,
});

describe("pages", () => {
  it("grow with the drawing", () => {
    expect(layoutPages([], origin).pages).toHaveLength(1);
    const [ink] = createPages([at(1200, 100, pdf(1))]).map((element) => ({
      ...element,
      customData: undefined,
    }));
    const { pages, used } = layoutPages([ink], origin);
    expect([pages.length, used]).toEqual([3, 2]);
  });

  it("come from the drawing, and a PDF ends with its last one", () => {
    const elements = createPages([
      at(0, 500, pdf(1)),
      at(500 + PAGE_GAP, 700, pdf(2)),
    ]);
    const { pages, bounds } = layoutPages(elements, origin, false);
    expect(pages.map(({ background }) => background)).toEqual([
      pdf(1).background,
      pdf(2).background,
    ]);
    expect(bounds.height).toBe(1200 + PAGE_GAP);
    const growing = layoutPages(elements, origin);
    expect(growing.pages[2]).toMatchObject({
      y: 1200 + 2 * PAGE_GAP,
      height: PAGE_HEIGHT,
      background: { kind: "paper", paper: null },
    });
  });

  it("don't believe what a drawing says of them", () => {
    const [element] = createPages([at(0, 500, pdf(1))]);
    const read = (mmsPage: unknown) =>
      readRecord({ ...element, customData: { mmsPage } } as ExcalidrawElement);
    expect(read({ asset: "a", number: -1 })?.background.kind).toBe("paper");
    expect(read({ asset: "a", number: 2, rotation: 45 })?.background).toEqual({
      kind: "pdf",
      asset: "a",
      number: 2,
      rotation: 0,
    });
    expect(read({ paper: "<b>" })?.background).toEqual({
      kind: "paper",
      paper: null,
    });
    expect(read("x")).toBeNull();
  });
});
