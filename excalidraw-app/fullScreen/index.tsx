/**
 * The whole screen for the paper, as in Samsung Notes: the bar with the menu
 * and the name goes, and Android's status bar with it. The tools stay, so one
 * can go on writing, and a button in the corner brings everything back.
 */
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { fullscreenIcon } from "@excalidraw/excalidraw/components/icons";
import { useI18n } from "@excalidraw/excalidraw/i18n";
import {
  MainMenu,
  Region,
  useEditorInterface,
} from "@excalidraw/excalidraw/index";
import { useEffect } from "react";
import { createPortal } from "react-dom";

import { atom, useAtom, useSetAtom } from "../app-jotai";
import { isNativeApp, setFullScreen } from "../native";

import { leaveIcon } from "./icons";

import "./fullScreen.scss";

const fullScreenAtom = atom(false);

const useMessages = () =>
  useI18n().langCode.startsWith("tr")
    ? { enter: "Tam ekran", leave: "Tam ekrandan çık" }
    : { enter: "Full screen", leave: "Leave full screen" };

/** A phone has no room for the button. */
export const FullScreenItem = () => {
  const setFull = useSetAtom(fullScreenAtom);
  const { formFactor } = useEditorInterface();
  const { enter } = useMessages();
  return formFactor !== "phone" ? null : (
    <MainMenu.Item icon={fullscreenIcon} onSelect={() => setFull(true)}>
      {enter}
    </MainMenu.Item>
  );
};

export const FullScreen = () => {
  const [full, setFull] = useAtom(fullScreenAtom);
  const { container } = useExcalidrawContainer();
  const m = useMessages();

  // the next note begins with its bar
  useEffect(() => () => setFull(false), [setFull]);

  useEffect(() => {
    if (!full) {
      return;
    }
    if (isNativeApp()) {
      setFullScreen(true);
      return () => setFullScreen(false);
    }
    let entered = false;
    const root = document.documentElement;
    // an iPhone has none; the bar is gone all the same
    root.requestFullscreen?.().then(
      () => {
        entered = true;
      },
      () => {},
    );
    // the browser has its own ways out
    const onChange = () => {
      if (entered && !document.fullscreenElement) {
        setFull(false);
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement === root) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [full, setFull]);

  if (!full) {
    return (
      <Region area="bottom-right">
        <Region.Item order={90}>
          <button
            type="button"
            className="help-icon mms-full-screen-enter"
            title={m.enter}
            aria-label={m.enter}
            onClick={() => setFull(true)}
          >
            {fullscreenIcon}
          </button>
        </Region.Item>
      </Region>
    );
  }
  return container
    ? createPortal(
        <button
          type="button"
          className="mms-full-screen"
          title={m.leave}
          aria-label={m.leave}
          onClick={() => setFull(false)}
        >
          {leaveIcon}
        </button>,
        container,
      )
    : null;
};
