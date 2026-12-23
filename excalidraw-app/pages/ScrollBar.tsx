/**
 * A thumb at the edge that shows where in the pages one is, and goes through
 * them when it is dragged, with the page's number beside it. It comes with
 * scrolling and goes again. As in Samsung Notes: how long it stays, how small
 * it gets, and that it is gone while the canvas is locked.
 */
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useHostSlot } from "../hostSlot";

import { usePageMessages } from "./messages";
import { scrollPlace, scrollTo } from "./scroll";

import type { RefObject } from "react";

import type { PageLimits } from "./pointer";

/** in ms */
const STAY = 2500;

const place = (container: HTMLElement, slot: HTMLElement) => {
  if (slot.parentElement !== container) {
    container.append(slot);
  }
};

export const ScrollBar = ({
  api,
  limits,
  locked,
  page,
  count,
  top,
}: {
  api: ExcalidrawImperativeAPI;
  limits: RefObject<PageLimits>;
  locked: boolean;
  /** the one in view, from 1 */
  page: number;
  count: number;
  top: number;
}) => {
  const slot = useHostSlot("mms-scroll-slot", place);
  const m = usePageMessages();
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (locked) {
      return;
    }
    const [track, thumb] = [trackRef.current!, thumbRef.current!];
    let timer = 0;
    let dragging: { from: number; at: number } | null = null;

    const placeOf = () =>
      scrollPlace(api.getAppState(), limits.current!, track.clientHeight);
    const wait = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => track.classList.remove("is-shown"), STAY);
    };
    const update = () => {
      const place = placeOf();
      if (!place) {
        track.classList.remove("is-shown");
        return;
      }
      thumb.style.height = `${place.size}px`;
      thumb.style.transform = `translateY(${place.start}px)`;
    };
    const unsubscribe = api.onScrollChange(() => {
      update();
      if (placeOf()) {
        track.classList.add("is-shown");
        if (!dragging) {
          wait();
        }
      }
    });
    update();

    const onDown = (event: PointerEvent) => {
      const place = placeOf();
      if (!place) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      thumb.setPointerCapture(event.pointerId);
      window.clearTimeout(timer);
      dragging = { from: event.clientY, at: place.start };
      track.classList.add("is-dragged");
    };
    const onMove = (event: PointerEvent) => {
      if (!dragging) {
        return;
      }
      event.stopPropagation();
      const scrollY = scrollTo(
        api.getAppState(),
        limits.current!,
        track.clientHeight,
        dragging.at + event.clientY - dragging.from,
      );
      if (scrollY !== null) {
        api.updateScene({ appState: { scrollY } });
      }
    };
    const onUp = (event: PointerEvent) => {
      if (dragging) {
        event.stopPropagation();
        dragging = null;
        track.classList.remove("is-dragged");
        wait();
      }
    };
    thumb.addEventListener("pointerdown", onDown);
    thumb.addEventListener("pointermove", onMove);
    thumb.addEventListener("pointerup", onUp);
    thumb.addEventListener("pointercancel", onUp);
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
      track.classList.remove("is-shown", "is-dragged");
      thumb.removeEventListener("pointerdown", onDown);
      thumb.removeEventListener("pointermove", onMove);
      thumb.removeEventListener("pointerup", onUp);
      thumb.removeEventListener("pointercancel", onUp);
    };
  }, [api, limits, locked]);

  return createPortal(
    <div ref={trackRef} className="mms-scroll" style={{ top }}>
      <div ref={thumbRef} className="mms-scroll__thumb" title={m.scroll}>
        <span>
          {page}/{count}
        </span>
      </div>
    </div>,
    slot,
  );
};
