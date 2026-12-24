/**
 * Scenes that are in use paint their own light, where their things are now.
 * The layer that shows the light of a drawing at rest leaves those out.
 */
const lit = new Set<string>();
const listeners = new Set<() => void>();

export const isLit = (frame: string | null) => frame !== null && lit.has(frame);
export const setLit = (frames: Iterable<string>) => {
  lit.clear();
  for (const frame of frames) {
    lit.add(frame);
  }
  listeners.forEach((listener) => listener());
};
export const watchLit = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
