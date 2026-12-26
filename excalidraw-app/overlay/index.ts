/**
 * What all our menus and panels do alike: they are seen as a whole, within
 * the screen and above the keyboard, and go with a tap beside them, Escape
 * and Android's back button, the last one that was opened first.
 */
import { useEffect, useLayoutEffect, useRef } from "react";

import { placeBeside, placeMenu } from "./place";

import type { Edges } from "./place";

import type { RefObject } from "react";

type Close = () => void;

const open: Close[] = [];

declare global {
  interface Window {
    /** Android asks before it goes back: true if something was closed. */
    mmsBack?: () => boolean;
  }
}

/** menus and dialogs of the editor, that know of Escape */
const EDITORS = ".Modal, .dropdown-menu, [data-radix-popper-content-wrapper]";
/** asked once: what stays open doesn't hold anybody */
const asked = new WeakSet<Element>();

window.mmsBack = () => {
  const last = open[open.length - 1];
  if (last) {
    last();
    return true;
  }
  const shown = [...document.querySelectorAll(EDITORS)].pop();
  if (!shown || asked.has(shown)) {
    return false;
  }
  asked.add(shown);
  const target = shown.contains(document.activeElement)
    ? document.activeElement!
    : shown;
  target.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "Escape",
      code: "Escape",
      bubbles: true,
      cancelable: true,
    }),
  );
  return true;
};

/** Escape and the back button close it, while it is there. */
export const useClosing = (
  isOpen: boolean,
  onClose: Close,
  {
    escape = true,
    isBusy,
  }: {
    escape?: boolean;
    /** Escape is meant for something else just now */
    isBusy?: () => boolean;
  } = {},
) => {
  const latest = useRef(onClose);
  latest.current = onClose;
  const busy = useRef(isBusy);
  busy.current = isBusy;
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const close = () => latest.current();
    open.push(close);
    const onKey = (event: KeyboardEvent) => {
      if (
        escape &&
        event.key === "Escape" &&
        !event.isComposing &&
        !busy.current?.() &&
        open[open.length - 1] === close
      ) {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      open.splice(open.indexOf(close), 1);
    };
  }, [isOpen, escape]);
};

/** A press anywhere else closes it, and does there what it does. */
export const useOutside = (
  isOpen: boolean,
  inside: RefObject<HTMLElement | null>,
  onClose: Close,
) => {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onDown = ({ target }: PointerEvent) => {
      if (!inside.current?.contains(target as Node)) {
        latest.current();
      }
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  }, [isOpen, inside]);
};

/** px to the edge of the screen */
const EDGE = 8;
/** what the tools of a phone take at the bottom */
const PHONE_TOOLS = 104;

/** What is free for a menu in the editor, the keyboard taken off. */
const freeIn = (editor: Element) => {
  const { left, top, right, bottom } = editor.getBoundingClientRect();
  const style = getComputedStyle(editor);
  const inset = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
  const view = window.visualViewport;
  const isPhone = editor.classList.contains("excalidraw--mobile");
  const low = bottom - (isPhone ? PHONE_TOOLS : EDGE) - inset("--sab");
  return {
    left: left + EDGE + inset("--sal"),
    top: top + EDGE + inset("--sat"),
    right: right - EDGE - inset("--sar"),
    bottom: view ? Math.min(low, view.offsetTop + view.height - EDGE) : low,
  };
};

/** Keeps a menu that stands by its button within the screen. */
export const usePlacing = (
  isOpen: boolean,
  menuRef: RefObject<HTMLElement | null>,
  anchorRef: RefObject<HTMLElement | null>,
  /** what it would rather not cover, on the screen */
  clearOf?: () => Edges | null,
) => {
  const thing = useRef(clearOf);
  thing.current = clearOf;
  useLayoutEffect(() => {
    const menu = menuRef.current;
    const anchor = anchorRef.current;
    const editor = menu?.closest(".excalidraw");
    if (!isOpen || !menu || !anchor || !editor) {
      return;
    }
    const place = () => {
      // as the styles have it
      menu.style.translate = "none";
      menu.style.maxHeight = "none";
      const own = menu.getBoundingClientRect();
      const button = anchor.getBoundingClientRect();
      const free = freeIn(editor);
      const other = thing.current?.();
      const { x, y, maxHeight } =
        (other && placeBeside(own, button, free, other)) ||
        placeMenu(own, button, free);
      menu.style.translate = `${x}px ${y}px`;
      menu.style.maxHeight = `${maxHeight}px`;
      menu.style.overflowY = "auto";
    };
    place();
    // its own height follows from the place: only others are watched
    const observer = new ResizeObserver(place);
    observer.observe(editor);
    observer.observe(anchor);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [isOpen, menuRef, anchorRef]);
};

/** All of it, for a menu that belongs to a button or a bar. */
export const useMenu = (
  isOpen: boolean,
  onClose: Close,
  menuRef: RefObject<HTMLElement | null>,
  anchorRef: RefObject<HTMLElement | null>,
  clearOf?: () => Edges | null,
) => {
  useClosing(isOpen, onClose);
  useOutside(isOpen, anchorRef, onClose);
  usePlacing(isOpen, menuRef, anchorRef, clearOf);
};
