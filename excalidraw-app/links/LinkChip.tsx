/** Says where a link leads, and goes there when it is tapped. */
import { useEffect } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useHostSlot } from "../hostSlot";
import { usePageMessages } from "../pages/messages";

import { urlLabel } from "./linkUrl";

import "./links.scss";

export const placeLinks = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    container.append(slot);
  }
};

export const LinkChip = ({
  api,
  url,
  x,
  y,
  onClose,
}: {
  api: ExcalidrawImperativeAPI;
  /** has gone through `safeUrl` */
  url: string;
  /** the middle of its upper edge, in pixels of the canvas */
  x: number;
  y: number;
  onClose: () => void;
}) => {
  const slot = useHostSlot("mms-link-slot", placeLinks);
  const m = usePageMessages();
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      if (!(event.target as Element).closest?.(".mms-link")) {
        onClose();
      }
    };
    window.addEventListener("pointerdown", onDown, true);
    const unwatch = api.onScrollChange(onClose);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      unwatch();
    };
  }, [api, onClose]);

  return createPortal(
    <a
      className="mms-link Island"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={url}
      style={{ left: `clamp(8.5rem, ${x}px, calc(100% - 8.5rem))`, top: y }}
      onClick={onClose}
    >
      <span>{urlLabel(url)}</span>
      <b>{m.openLink}</b>
    </a>,
    slot,
  );
};
