import { describe, expect, it } from "vitest";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { mechanismOf } from "./kind";
import { REPLICATION, TRANSCRIPTION, TRANSLATION } from "./samplesOfLife";
import { createSession } from "./session";

import type { Sample } from "./samples";

const PAIRS = ["AT", "TA", "GC", "CG", "AU", "UA"];
const HIGH = 36;

const partsOf = ({ things }: Sample) =>
  things.map(
    ({ animation, group, ...thing }) =>
      ({
        ...{ angle: 0, isDeleted: false, boundElements: null, locked: false },
        // texts are measured when they are put in a drawing
        ...{ width: 12, height: 24, strokeColor: "#1e1e1e", ...thing },
        groupIds: group ? [group] : [],
        customData: { ...(animation?.length && { animation }) },
      } as unknown as ExcalidrawElement),
  );
const letterOf = ({ things }: Sample, id: string) =>
  things.find((thing) => thing.id === `${id}-letter`)!.text!;

/** Where the boxes of letters are at a moment, and which are seen. */
const at = (sample: Sample, time: number) => {
  const session = createSession(partsOf(sample));
  session.seek(time);
  const placeOf = (id: string) => {
    const { context } = session;
    const thing = sample.things.find((one) => one.id === id)!;
    const places = session.places().get(id) ?? [1, 0, 0, 1, 0, 0];
    return {
      x: thing.x + places[4] + (thing.width ?? 0) / 2,
      y: thing.y + places[5] + (thing.height ?? 0) / 2,
      seen: session.opacityOf(id),
      context,
    };
  };
  return { session, placeOf };
};
const count = ({ things }: Sample, start: string) =>
  things.filter(({ id }) => new RegExp(`^${start}-\\d+$`).test(id)).length;

describe("animations of what happens to DNA", () => {
  it("have no steps that can't be, and are known as what they are", () => {
    for (const sample of [REPLICATION, TRANSCRIPTION, TRANSLATION]) {
      const parts = partsOf(sample);
      const session = createSession(parts);
      expect(session.timeline!.problems).toEqual([]);
      expect(session.end).toBeGreaterThan(sample.stages!.at(-1)!.at);
      expect(mechanismOf(parts).kind).toBe("native_animation");
      expect(session.player().physics).toBe(null);
      const ids = sample.things.map(({ id }) => id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("replication ends with two molecules, each half old and half new", () => {
    const { session, placeOf } = at(REPLICATION, 60);
    expect(session.end).toBeLessThan(60);
    for (let i = 0; i < count(REPLICATION, "old"); i++) {
      for (const [old, fresh, side] of [
        ["old", "late", 1],
        ["other", "lead", -1],
      ] as const) {
        const [a, b] = [placeOf(`${old}-${i}`), placeOf(`${fresh}-${i}`)];
        expect(b.x).toBeCloseTo(a.x);
        expect(b.y).toBeCloseTo(a.y + side * HIGH);
        expect([a.seen, b.seen]).toEqual([1, 1]);
        expect(PAIRS).toContain(
          letterOf(REPLICATION, `${old}-${i}`) +
            letterOf(REPLICATION, `${fresh}-${i}`),
        );
      }
    }
    expect(placeOf("helicase").seen).toBe(0);
  });
  it("one new strand follows the fork, the other grows away from it", () => {
    const bound = (id: string) =>
      Number(
        partsOf(REPLICATION)
          .find((one) => one.id === id)!
          .customData!.animation.at(-1).at,
      );
    const [lead, late] = ["lead", "late"].map((name) =>
      Array.from({ length: 8 }, (_, i) => bound(`${name}-${i}`)),
    );
    expect(lead).toEqual([...lead].sort((a, b) => a - b));
    for (const part of [late.slice(0, 4), late.slice(4)]) {
      expect(part).toEqual([...part].sort((a, b) => b - a));
    }
    // nothing binds before the pair is open
    for (let i = 0; i < 8; i++) {
      const { placeOf } = at(REPLICATION, Math.min(lead[i], late[i]));
      const apart = placeOf(`other-${i}`).y - placeOf(`old-${i}`).y;
      expect(apart).toBeGreaterThan(HIGH + 190);
    }
  });

  it("transcription writes the coding strand with U, 5′ to 3′", () => {
    const { placeOf } = at(TRANSCRIPTION, 60);
    const long = count(TRANSCRIPTION, "rna");
    const made = Array.from({ length: long }, (_, i) =>
      letterOf(TRANSCRIPTION, `rna-${i}`),
    ).join("");
    expect(made).toBe("AUGCCUGAAUAG");
    for (let i = 0; i < long; i++) {
      const [rna, coding, template] = ["rna", "coding", "template"].map(
        (name) => placeOf(`${name}-${i}`),
      );
      expect(rna.x).toBeCloseTo(template.x);
      expect(rna.seen).toBe(1);
      // the double strand is closed again
      expect(template.y - coding.y).toBeCloseTo(HIGH);
      expect(PAIRS).toContain(
        letterOf(TRANSCRIPTION, `template-${i}`) +
          letterOf(TRANSCRIPTION, `rna-${i}`),
      );
    }
  });
  it("the coding strand is out of the way where RNA is made", () => {
    for (let i = 0; i < 12; i++) {
      // bound to the template
      const { placeOf } = at(TRANSCRIPTION, 1 + i + 1.2);
      expect(placeOf(`template-${i}`).y - placeOf(`rna-${i}`).y).toBeCloseTo(
        HIGH,
      );
      expect(placeOf(`rna-${i}`).y - placeOf(`coding-${i}`).y).toBeGreaterThan(
        HIGH,
      );
    }
  });

  it("translation joins what the codons say, in their order", () => {
    // when each tRNA has come, it fits its codon
    [1.6, 6, 10].forEach((time, i) => {
      const { placeOf } = at(TRANSLATION, time);
      const trna = placeOf(`trna-${i}`);
      expect(trna.seen).toBe(1);
      for (let k = 0; k < 3; k++) {
        const [codon, anti] = [placeOf(`m-${i}-${k}`), placeOf(`t-${i}-${k}`)];
        expect(anti.x).toBeCloseTo(codon.x);
        expect(anti.y).toBeCloseTo(codon.y - HIGH);
        expect(PAIRS).toContain(
          letterOf(TRANSLATION, `m-${i}-${k}`) +
            letterOf(TRANSLATION, `t-${i}-${k}`),
        );
      }
      // and the ribosome is over it
      expect(
        Math.abs(placeOf("ribosome").x - placeOf(`m-${i}-1`).x),
      ).toBeLessThan(100);
    });
    const { placeOf } = at(TRANSLATION, 60);
    const chain = [0, 1, 2].map((i) => placeOf(`amino-${i}`));
    expect(chain.map(({ seen }) => seen)).toEqual([1, 1, 1]);
    expect(chain[1].x - chain[0].x).toBeCloseTo(54);
    expect(chain[2].x - chain[1].x).toBeCloseTo(54);
    expect(chain[0].y).toBeCloseTo(chain[2].y);
    for (const gone of ["ribosome", "release", "trna-0", "trna-1", "trna-2"]) {
      expect(placeOf(gone).seen).toBe(0);
    }
  });
});
