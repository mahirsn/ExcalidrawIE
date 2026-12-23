import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { CloseIcon } from "@excalidraw/excalidraw/components/icons";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useI18n } from "@excalidraw/excalidraw/i18n";
import { MainMenu } from "@excalidraw/excalidraw/index";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { atom, useAtom, useAtomValue, useSetAtom } from "../app-jotai";
import { useHostSlot } from "../hostSlot";
import { pageSettingsAtom } from "../pages/state";

import { backIcon, forwardIcon, lineIcon, padIcon } from "./icons";
import { openPad } from "./pad";

import "./writingPad.scss";

import type { Pad } from "./pad";

const openAtom = atom(false);

const en = {
  title: "Writing pad",
  hint: "Write here in large",
  back: "Back",
  forward: "Forward",
  line: "Next line",
  move: "Move",
  close: "Close",
};
const tr: typeof en = {
  title: "Yazma alanı",
  hint: "Buraya büyük yaz",
  back: "Geri",
  forward: "İleri",
  line: "Alt satır",
  move: "Taşı",
  close: "Kapat",
};
const useMessages = () => (useI18n().langCode.startsWith("tr") ? tr : en);

const place = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    container.append(slot);
  }
};

export const WritingPadMenuItem = () => {
  const setOpen = useSetAtom(openAtom);
  return (
    <MainMenu.Item icon={padIcon} onSelect={() => setOpen(true)}>
      {useMessages().title}
    </MainMenu.Item>
  );
};

const PadOf = ({
  api,
  close,
}: {
  api: ExcalidrawImperativeAPI;
  close: () => void;
}) => {
  const m = useMessages();
  const slot = useHostSlot("mms-pad-slot", place);
  const { container } = useExcalidrawContainer();
  const pages = useAtomValue(pageSettingsAtom);
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const pad = useRef<Pad | null>(null);
  const { activeTool, viewModeEnabled } = useUIAppState();
  const writes = activeTool.type === "freedraw" || activeTool.type === "eraser";
  const hasPen = useRef(false);
  const grip = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (!container || !canvasRef.current || !frameRef.current) {
      return;
    }
    const opened = openPad(
      api,
      container,
      canvasRef.current,
      frameRef.current,
      () => pagesRef.current,
    );
    pad.current = opened;
    api.setActiveTool({ type: "freedraw" });
    return () => opened.close();
  }, [api, container]);

  // other tools need the whole paper
  useEffect(() => {
    if (writes && !viewModeEnabled) {
      hasPen.current = true;
    } else if (hasPen.current || viewModeEnabled) {
      close();
    }
  }, [writes, viewModeEnabled, close]);

  const button = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
  ) => (
    <button type="button" title={label} aria-label={label} onClick={onClick}>
      {icon}
    </button>
  );
  return createPortal(
    <>
      <div ref={frameRef} className="mms-pad__frame">
        <div
          className="mms-pad__handle"
          title={m.move}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            grip.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              const { clientX: x, clientY: y } = event;
              pad.current?.drag(x - grip.current.x, y - grip.current.y);
              grip.current = { x, y };
            }
          }}
        />
      </div>
      <div className="mms-pad Island" role="dialog" aria-label={m.title}>
        <div className="mms-pad__bar">
          <span>{m.hint}</span>
          {button(m.back, backIcon, () => pad.current?.back())}
          {button(m.forward, forwardIcon, () => pad.current?.forward())}
          {button(m.line, lineIcon, () => pad.current?.nextLine())}
          {button(m.close, CloseIcon, close)}
        </div>
        <canvas ref={canvasRef} className="mms-pad__paper" />
      </div>
    </>,
    slot,
  );
};

export const WritingPad = ({
  excalidrawAPI,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}) => {
  const [open, setOpen] = useAtom(openAtom);
  // the next note begins without it
  useEffect(() => () => setOpen(false), [setOpen]);
  const close = useRef(() => setOpen(false)).current;
  return open && excalidrawAPI ? (
    <PadOf api={excalidrawAPI} close={close} />
  ) : null;
};
