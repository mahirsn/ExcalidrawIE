/**
 * The editor's short messages on a phone, where it shows none: that a drawing
 * can't be saved, or that pages are deleted, has to be seen there, too.
 */
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { Toast } from "@excalidraw/excalidraw/components/Toast";
import { useEditorInterface } from "@excalidraw/excalidraw/index";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useHostSlot } from "./hostSlot";

import "./phoneMessages.scss";

const place = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    // answering one doesn't close the panel it came from
    slot.dataset.preventOutsideClick = "";
    container.append(slot);
  }
};

const Message = ({ api }: { api: ExcalidrawImperativeAPI }) => {
  const slot = useHostSlot("mms-message", place);
  const { toast } = useUIAppState();
  return toast
    ? createPortal(
        <Toast
          message={toast.message}
          onClose={() => api.setToast(null)}
          duration={toast.duration}
          closable={toast.closable}
          action={toast.action}
          timerKey={toast}
        />,
        slot,
      )
    : null;
};

export const PhoneMessages = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => {
  const phone = useEditorInterface().formFactor === "phone";
  return excalidrawAPI && phone ? <Message api={excalidrawAPI} /> : null;
};
