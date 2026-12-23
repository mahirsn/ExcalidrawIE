/** How far the pages are zoomed, while they are, with a button to fit them. */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useHostSlot } from "../hostSlot";

import { usePageMessages } from "./messages";

/** how long it stays after the last change */
const STAY = 2000;
/** opening a drawing zooms too */
const OPENING = 1000;

const place = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    container.append(slot);
  }
};

export const ZoomPill = ({
  api,
  top,
  fitted,
  onFit,
}: {
  api: ExcalidrawImperativeAPI;
  top: number;
  /** the zoom at which there is nothing left to fit */
  fitted: number;
  onFit: () => void;
}) => {
  const slot = useHostSlot("mms-zoom-slot", place);
  const m = usePageMessages();
  const [percent, setPercent] = useState<number | null>(null);

  useEffect(() => {
    const opened = performance.now();
    let last = api.getAppState().zoom.value;
    let timer = 0;
    const unsubscribe = api.onScrollChange((_x, _y, { value }) => {
      if (Math.abs(value - last) < 0.001) {
        return;
      }
      last = value;
      if (performance.now() - opened < OPENING) {
        return;
      }
      setPercent(Math.round(value * 100));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setPercent(null), STAY);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [api]);

  return percent === null
    ? null
    : createPortal(
        <div className="mms-zoom Island" style={{ top }}>
          <span role="status" aria-label={m.zoom}>
            {percent}%
          </span>
          <button
            type="button"
            title={m.fitWidth}
            disabled={Math.round(fitted * 100) === percent}
            onClick={onFit}
          >
            {m.fit}
          </button>
        </div>,
        slot,
      );
};
