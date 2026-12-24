import { atom } from "../app-jotai";

const KEY = "mms-tools-pinned";

const load = () => {
  try {
    return localStorage.getItem(KEY) !== "false";
  } catch {
    return true;
  }
};

export const fullScreenAtom = atom(false);

const keptAtom = atom(load());

/** Whether the tools stay in full screen, or go while one writes. */
export const toolsPinnedAtom = atom(
  (get) => get(keptAtom),
  (_get, set, pinned: boolean) => {
    set(keptAtom, pinned);
    try {
      localStorage.setItem(KEY, String(pinned));
    } catch {
      // it is known until the app is closed
    }
  },
);

/** The whole height is there for a page. */
export const toolsGiveWayAtom = atom(
  (get) => get(fullScreenAtom) && !get(keptAtom),
);
