/**
 * What a drawn thing is in a circuit. It is kept with the element as data. A
 * document may come from anywhere: only what is known here counts.
 */
import type { ExcalidrawElement } from "@excalidraw/element/types";

export const PARTS = [
  "battery",
  "resistor",
  "lamp",
  "switch",
  "capacitor",
  "coil",
  "ammeter",
  "voltmeter",
] as const;
export type PartKind = typeof PARTS[number];

/** the least, the most, and what it is when nobody says it */
export const LIMITS = {
  /** V, of a battery */
  volts: [0, 10000, 9],
  /** Hz, of a battery that is a source of alternating current; 0: it isn't */
  hertz: [0, 20, 0],
  /** Ω, inside a battery */
  inner: [0, 1000, 0],
  /** Ω, of a resistor, a lamp or the wire of a coil */
  ohms: [0.01, 1e7, 10],
  /** F */
  farads: [1e-6, 10, 0.1],
  /** of a coil */
  turns: [1, 100_000, 500],
  /** H, of a coil; 0: what its turns and its size make */
  henries: [0, 1000, 0],
  /** of a switch: 1 or 0 */
  closed: [0, 1, 1],
} as const;
export type Amount = keyof typeof LIMITS;
export const AMOUNTS: Record<PartKind, readonly Amount[]> = {
  battery: ["volts", "inner", "hertz"],
  resistor: ["ohms"],
  lamp: ["ohms"],
  switch: ["closed"],
  capacitor: ["farads"],
  coil: ["turns", "ohms", "henries"],
  ammeter: [],
  voltmeter: [],
};
export type Circuit = { is: PartKind } & Partial<Record<Amount, number>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const readCircuit = ({
  customData,
}: Pick<ExcalidrawElement, "customData">): Circuit | null => {
  const given: unknown = customData?.circuit;
  const is = isRecord(given) && PARTS.find((part) => part === given.is);
  if (!isRecord(given) || !is) {
    return null;
  }
  const circuit: Circuit = { is };
  for (const key of AMOUNTS[is]) {
    const value =
      typeof given[key] === "boolean" ? Number(given[key]) : given[key];
    const [least, most] = LIMITS[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      circuit[key] = Math.min(most, Math.max(least, value));
    }
  }
  return circuit;
};
export const amountOf = (circuit: Circuit, key: Amount) =>
  circuit[key] ?? LIMITS[key][2];
