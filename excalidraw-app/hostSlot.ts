import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { useEffect, useState } from "react";

/**
 * An element of the app's own between the editor's (e.g. in its toolbar),
 * where it has no region for host UI. `place` puts it there, and runs again
 * whenever the editor rebuilds its UI (rotating the device, leaving view
 * mode), so it must do nothing when the element is in place.
 */
export const useHostSlot = (
  className: string,
  place: (container: HTMLElement, slot: HTMLElement) => void,
) => {
  const { container } = useExcalidrawContainer();
  const [slot] = useState(() => {
    const element = document.createElement("div");
    element.className = className;
    return element;
  });

  useEffect(() => {
    if (!container) {
      return;
    }
    const run = () => place(container, slot);
    run();
    const observer = new MutationObserver(run);
    observer.observe(container, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      slot.remove();
    };
  }, [container, slot, place]);

  return slot;
};
