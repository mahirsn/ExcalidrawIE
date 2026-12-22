import { newElement } from "@excalidraw/element";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { arrangePages } from "./arrange";
import { layoutPages, PAGE_GAP } from "./layout";
import { createPages } from "./record";

const box = (x: number, y: number, more = {}) =>
  newElement({ type: "rectangle", x, y, width: 40, height: 20, ...more });

const pdf = (number: number, y: number, height: number) => ({
  x: 0,
  y,
  width: 794,
  height,
  background: { kind: "pdf", asset: "a", number, rotation: 0 } as const,
  bookmark: false,
});

/** Two pages of a PDF, 500 and 700 tall, with a box on each. */
const setup = () => {
  const pages = createPages([pdf(1, 0, 500), pdf(2, 500 + PAGE_GAP, 700)]);
  const [a, b] = [box(100, 100), box(100, 624)];
  const elements: ExcalidrawElement[] = [...pages, a, b];
  return { elements, a, b, layout: layout(elements) };
};
const layout = (elements: readonly ExcalidrawElement[]) =>
  layoutPages(elements, { x: 0, y: 0 }, false);
const numbers = (elements: readonly ExcalidrawElement[]) =>
  layout(elements).pages.map(({ background }) =>
    background.kind === "pdf" ? background.number : 0,
  );
const find = (elements: readonly ExcalidrawElement[], id: string) =>
  elements.find((element) => element.id === id)!;

describe("arranging pages", () => {
  it("takes along what is on them", () => {
    const { elements, a, b, layout } = setup();
    const next = arrangePages(elements, layout, [{ page: 1 }, { page: 0 }]);
    expect(numbers(next.elements)).toEqual([2, 1]);
    expect(find(next.elements, a.id).y).toBe(100 + 700 + PAGE_GAP);
    expect(find(next.elements, b.id).y).toBe(100);
  });

  it("deletes a page with what is on it, and closes the gap", () => {
    const { elements, a, b, layout } = setup();
    const next = arrangePages(elements, layout, [{ page: 1 }]);
    expect(numbers(next.elements)).toEqual([2]);
    expect(find(next.elements, a.id).isDeleted).toBe(true);
    expect(find(next.elements, b.id).y).toBe(100);
  });

  it("copies a page and adds an empty one", () => {
    const { elements, layout } = setup();
    const next = arrangePages(elements, layout, [
      { page: 0 },
      { page: 0, copy: true },
      "blank",
      { page: 1 },
    ]);
    expect(numbers(next.elements)).toEqual([1, 1, 0, 2]);
    const boxes = next.elements.filter(({ type }) => type === "rectangle");
    expect(boxes.map(({ y }) => y).sort((a, b) => a - b)).toEqual([
      100,
      100 + 500 + PAGE_GAP,
      100 + 2 * 500 + 1123 + 3 * PAGE_GAP,
    ]);
    expect(new Set(next.elements.map(({ id }) => id)).size).toBe(
      next.elements.length,
    );
  });

  it("turns a page; four times is as before", () => {
    const { elements, a, layout: first } = setup();
    const turn = [{ page: 0, turn: true }, { page: 1 }];
    let next = arrangePages(elements, first, turn);
    expect(next.pages[0]).toMatchObject({
      x: 147,
      width: 500,
      height: 794,
      background: { rotation: 90 },
    });
    // its middle was at 120, 110 of a page 500 tall: now 390, 120
    const box = find(next.elements, a.id);
    expect([box.x + 20 - 147, box.y + 10]).toEqual([390, 120]);
    for (let i = 0; i < 3; i++) {
      next = arrangePages(next.elements, layout(next.elements), turn);
    }
    const again = find(next.elements, a.id);
    expect(again.x).toBeCloseTo(a.x);
    expect(again.y).toBeCloseTo(a.y);
    expect(next.pages[0]).toMatchObject({ width: 794, height: 500 });
  });

  it("keeps a group on one page", () => {
    const { elements, layout } = setup();
    const group = { groupIds: ["g"] };
    const [c, d] = [box(0, 380, group), box(0, 540, group)];
    const next = arrangePages([...elements, c, d], layout, [
      { page: 1 },
      { page: 0 },
    ]);
    const moved = [c, d].map(({ id, y }) => find(next.elements, id).y - y);
    expect(moved[0]).toBe(moved[1]);
  });
});
