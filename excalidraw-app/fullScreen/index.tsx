/**
 * The whole screen for the paper, as in Samsung Notes: the bar with the menu
 * and the name goes, and Android's status bar with it. The tools stay, so one
 * can go on writing, and a button in the corner brings everything back. Not
 * pinned, they go too while one writes, and a tap at the top brings them back.
 */
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import {
  collapseDownIcon,
  fullscreenIcon,
  PinIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useI18n } from "@excalidraw/excalidraw/i18n";
import {
  MainMenu,
  Region,
  useEditorInterface,
} from "@excalidraw/excalidraw/index";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { useAtom, useSetAtom } from "../app-jotai";
import { useClosing } from "../overlay";
import { isNativeApp, setFullScreen } from "../native";

import { leaveIcon } from "./icons";
import { fullScreenAtom, toolsPinnedAtom } from "./state";

import "./fullScreen.scss";

const useMessages = () =>
  useI18n().langCode.startsWith("tr")
    ? {
        enter: "Tam ekran",
        leave: "Tam ekrandan çık",
        pin: "Araçlar sabit kalsın",
        show: "Araçları göster",
      }
    : {
        enter: "Full screen",
        leave: "Leave full screen",
        pin: "Keep the tools in place",
        show: "Show the tools",
      };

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
  const phone = useEditorInterface().formFactor === "phone";
  const [pinned, setPinned] = useAtom(toolsPinnedAtom);
  const [away, setAway] = useState(false);

  // they go when the canvas is touched, not by themselves under a hand
  const goes = full && !pinned && !phone;
  useEffect(() => {
    if (!goes || !container) {
      return;
    }
    const hide = (event: PointerEvent) => {
      if (
        event.target instanceof HTMLCanvasElement &&
        event.target.classList.contains("interactive")
      ) {
        setAway(true);
      }
    };
    container.addEventListener("pointerdown", hide, true);
    return () => {
      container.removeEventListener("pointerdown", hide, true);
      setAway(false);
    };
  }, [goes, container]);
  const isAway = goes && away;
  useEffect(() => {
    container?.classList.toggle("mms-tools-away", isAway);
    return () => container?.classList.remove("mms-tools-away");
  }, [container, isAway]);

  // the browser has its own way out with Escape
  useClosing(full, () => setFull(false), { escape: false });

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
        <>
          {isAway && (
            <button
              type="button"
              className="mms-tools-show"
              title={m.show}
              aria-label={m.show}
              onClick={() => setAway(false)}
            >
              {collapseDownIcon}
            </button>
          )}
          <div className="mms-full-screen">
            {!phone && (
              <button
                type="button"
                title={m.pin}
                aria-label={m.pin}
                aria-pressed={pinned}
                onClick={() => setPinned(!pinned)}
              >
                {PinIcon}
              </button>
            )}
            <button
              type="button"
              className="mms-full-screen__leave"
              title={m.leave}
              aria-label={m.leave}
              onClick={() => setFull(false)}
            >
              {leaveIcon}
            </button>
          </div>
        </>,
        container,
      )
    : null;
};
