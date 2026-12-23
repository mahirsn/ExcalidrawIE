import { newFreeDrawElement } from "@excalidraw/element";

import { setLifted } from "./tape";

const tape = (opacity: number) =>
  newFreeDrawElement({
    type: "freedraw",
    x: 0,
    y: 0,
    opacity,
    points: [],
    customData: { mmsPen: "tape" },
  } as unknown as Parameters<typeof newFreeDrawElement>[0]);

describe("tape", () => {
  it("is as opaque as before when it is put back", () => {
    const lifted = setLifted(tape(70), true);
    expect(lifted.opacity).toBe(15);
    expect(setLifted(lifted, true)).toBe(lifted);
    const back = setLifted(lifted, false);
    expect(back.opacity).toBe(70);
    expect(back.customData).toEqual({ mmsPen: "tape", mmsLifted: false });
  });

  it("covers again when it was lifted by an older version", () => {
    const old = { ...tape(15), customData: { mmsLifted: true } };
    expect(setLifted(old, false).opacity).toBe(100);
  });
});
