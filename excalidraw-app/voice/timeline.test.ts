import { Clock, clockText, markOf, replayAt } from "./timeline";

const stroke = (id: string, mmsVoice?: unknown) => ({
  id,
  customData: mmsVoice === undefined ? undefined : { mmsVoice },
});

describe("recordings", () => {
  it("count their time without the pauses", () => {
    let now = 1000;
    const clock = new Clock(() => now);
    now += 5000;
    expect(clock.time).toBe(5000);
    clock.pause();
    now += 60_000;
    expect([clock.time, clock.paused]).toEqual([5000, true]);
    clock.resume();
    clock.resume();
    now += 250;
    expect([clock.time, clock.paused]).toEqual([5250, false]);
  });

  it("know what was written after a moment", () => {
    const elements = [
      stroke("before"),
      stroke("b", ["one", 4000]),
      stroke("a", ["one", 1000]),
      stroke("other", ["two", 9000]),
      stroke("c", ["one", 7000]),
    ];
    const { later, last } = replayAt(elements, "one", 5000);
    expect(later.map(({ id }) => id)).toEqual(["c"]);
    expect(last?.id).toBe("b");
    expect(replayAt(elements, "one", 0).last).toBeNull();
    expect(replayAt(elements, "one", 0).later).toHaveLength(3);
  });

  it("don't believe what a drawing says", () => {
    expect(markOf(stroke("x", "one"))).toBeNull();
    expect(markOf(stroke("x", ["one", "late"]))).toBeNull();
    expect(markOf(stroke("x", [1, 2]))).toBeNull();
    expect(markOf(stroke("x"))).toBeNull();
  });

  it("are told as on a clock", () => {
    expect([0, 65_400, 3_725_000].map(clockText)).toEqual([
      "00:00",
      "01:05",
      "1:02:05",
    ]);
  });
});
