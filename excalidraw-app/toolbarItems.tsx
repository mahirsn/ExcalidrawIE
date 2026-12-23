/** Puts items at the end of the menu with more tools in the editor's toolbar. */
import { MainMenu } from "@excalidraw/excalidraw/index";
import { useTunnels } from "@excalidraw/excalidraw/context/tunnels";
import { memo, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ReactNode } from "react";

/** The editor has a place for a host's item, but in the middle of the list. */
const AtTheEnd = ({ children }: { children: ReactNode }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const menu = ref.current?.closest(".dropdown-menu-container");
    if (!menu) {
      return;
    }
    const end = document.createElement("div");
    end.className = "mms-tools";
    menu.append(end);
    setSlot(end);
    return () => end.remove();
  }, []);
  return (
    <>
      <span ref={ref} hidden />
      {slot &&
        createPortal(
          <>
            <MainMenu.Separator />
            {children}
          </>,
          slot,
        )}
    </>
  );
};

export const ToolbarItems = memo(({ items }: { items: ReactNode }) => {
  const { TTDDialogTriggerTunnel } = useTunnels();
  return (
    <TTDDialogTriggerTunnel.In>
      <AtTheEnd>{items}</AtTheEnd>
    </TTDDialogTriggerTunnel.In>
  );
});
