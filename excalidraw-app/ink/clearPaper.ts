/** Who shows something below the drawing, so that its paper has to be clear. */
import { useLayoutEffect } from "react";

let count = 0;
const listeners = new Set<() => void>();
const say = () => listeners.forEach((listener) => listener());

export const isPaperClear = () => count > 0;

export const onPaperChange = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** While this is there, what lies below the canvas is seen through it. */
export const useClearPaper = () =>
  useLayoutEffect(() => {
    count++;
    if (count === 1) {
      say();
    }
    return () => {
      count--;
      if (count === 0) {
        say();
      }
    };
  }, []);
