import { atom } from "../app-jotai";

/** Asked by the button in the editor; Root takes it there. */
export const goHomeAtom = atom<{ go: () => void }>({ go: () => {} });
