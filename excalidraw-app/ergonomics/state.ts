import { atom } from "../app-jotai";

const KEY = "mms-ergonomics";

type Ergonomics = {
  /** the tools are at the bottom, nearer to a hand that holds the tablet */
  low: boolean;
  /** the properties are at the right, out from below a left hand */
  left: boolean;
};

const load = (): Ergonomics => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { low: saved.low === true, left: saved.left === true };
  } catch {
    return { low: false, left: false };
  }
};

const keptAtom = atom(load());

/** How the tools lie to the hand, on this device. */
export const ergonomicsAtom = atom(
  (get) => get(keptAtom),
  (get, set, change: Partial<Ergonomics>) => {
    const next = { ...get(keptAtom), ...change };
    set(keptAtom, next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // it is known until the app is closed
    }
  },
);
