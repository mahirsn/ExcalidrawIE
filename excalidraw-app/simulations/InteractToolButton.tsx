import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { interactIcon } from "./icons";
import { isInteractTool, toggleInteractTool } from "./interactTool";
import { useSimMessages } from "./messages";

/**
 * The toolbar has no slot for a host's tools, so a host element is kept
 * right after the hand tool, also when the toolbar is rebuilt (rotating the
 * device, leaving view mode).
 */
const useToolbarSlot = () => {
  const { container } = useExcalidrawContainer();
  const [slot] = useState(() => {
    const element = document.createElement("div");
    element.className = "mms-tool";
    return element;
  });

  useEffect(() => {
    if (!container) {
      return;
    }
    const place = () => {
      const hand = container
        .querySelector('[data-testid="toolbar-hand"]')
        ?.closest(".ToolIcon");
      if (hand && hand.nextSibling !== slot) {
        hand.after(slot);
      }
    };
    place();
    const observer = new MutationObserver(place);
    observer.observe(container, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      slot.remove();
    };
  }, [container, slot]);

  return slot;
};

export const InteractToolButton = ({
  api,
}: {
  api: ExcalidrawImperativeAPI;
}) => {
  const slot = useToolbarSlot();
  const m = useSimMessages();
  const active = isInteractTool(useUIAppState().activeTool);

  useEffect(() => {
    if (!active) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        toggleInteractTool(api);
      }
    };
    // the hand's own button would toggle, as the hand is already active
    const onClick = (event: MouseEvent) => {
      const button = (event.target as Element).closest?.(".ToolIcon");
      if (button && button.nextSibling === slot) {
        event.preventDefault();
        event.stopPropagation();
        api.setActiveTool({ type: "hand" });
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("click", onClick, true);
    };
  }, [active, api, slot]);

  return createPortal(
    <button
      type="button"
      className="mms-tool__button"
      title={m.interactMode}
      aria-label={m.interactMode}
      aria-pressed={active}
      onClick={() => toggleInteractTool(api)}
    >
      {interactIcon}
    </button>,
    slot,
  );
};
