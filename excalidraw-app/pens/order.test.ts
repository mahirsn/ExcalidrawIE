import { newElement, syncInvalidIndices } from "@excalidraw/element";
import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { copyBeside, moveTo } from "./order";

const box = (id: string, more: object = {}) =>
  ({
    ...newElement({ type: "rectangle", x: 0, y: 0, width: 10, height: 10 }),
    id,
    ...more,
  } as ExcalidrawElement);

const ids = (elements: readonly ExcalidrawElement[]) =>
  elements.map(({ id }) => id).join("");

const inOrder = (elements: readonly ExcalidrawElement[]) =>
  elements.every(({ index }, i) => i === 0 || index! > elements[i - 1].index!);

const scene = (first: object = {}) =>
  syncInvalidIndices([box("a", first), box("b"), box("c"), box("d")]);

describe("the order of selected writing", () => {
  it("goes to the front and to the back, leaving the old elements", () => {
    const all = scene();
    const before = all.map(({ index }) => index);
    const front = moveTo("front", all, { b: true });
    const back = moveTo("back", all, { b: true, c: true });
    expect(ids(front)).toBe("acdb");
    expect(ids(back)).toBe("bcad");
    expect(inOrder(front) && inOrder(back)).toBe(true);
    expect(all.map(({ index }) => index)).toEqual(before);
    expect(front[3].version).toBeGreaterThan(all[1].version);
  });

  it("stays above the picture of a page", () => {
    const back = moveTo(
      "back",
      scene({ type: "image", customData: { mmsPage: true } }),
      { d: true },
    );
    expect(ids(back)).toBe("adbc");
    expect(inOrder(back)).toBe(true);
  });

  it("is copied beside itself", () => {
    const all = scene();
    const { elements, copies } = copyBeside(all, { b: true });
    const copy = elements.find(({ id }) => copies[id])!;
    expect(elements).toHaveLength(5);
    expect(elements.indexOf(copy)).toBe(2);
    expect([copy.x, copy.y]).toEqual([24, 24]);
    expect(inOrder(elements)).toBe(true);
    expect([all[1].x, all[1].y]).toEqual([0, 0]);
  });
});
