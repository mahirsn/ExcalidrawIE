/** The rules of one thing, beside the drawing: held at a side, or folded. */
import {
  collapseDownIcon,
  collapseUpIcon,
  PinIcon,
} from "@excalidraw/excalidraw/components/icons";
import clsx from "clsx";
import { useLayoutEffect, useMemo, useRef, useState } from "react";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { useAtomValue } from "../app-jotai";
import { sideOf } from "../behaviors/beside";
import { ergonomicsAtom } from "../ergonomics/state";

import { usePhysicsMessages } from "./messages";

import type { ReactNode } from "react";

type Side = "left" | "right";

/** as it was left, for the next thing that is tapped */
let held: Side | null = null;
let folded = false;

/** px, as in physics.scss */
const WIDTH = 320;
const TOP = 72;
const GAP = 8;

export const Inspector = ({
  api,
  ids,
  taken = 0,
  children,
}: {
  api: ExcalidrawImperativeAPI;
  /** what it is about, and doesn't lie over */
  ids: readonly string[];
  /** px at the side that the editor's own properties take */
  taken?: number;
  children: ReactNode;
}) => {
  const m = usePhysicsMessages();
  const [pinned, setPinned] = useState(held);
  const [isFolded, setFolded] = useState(folded);
  const isLeftHanded = useAtomValue(ergonomicsAtom).left;
  // found once for each thing: it doesn't jump while one sets it up
  const about = ids.join();
  const side = useMemo(
    (): Side =>
      sideOf(api, about.split(","), isLeftHanded ? 0 : taken, WIDTH) === "left"
        ? "left"
        : "right",
    [api, about, taken, isLeftHanded],
  );
  const at = pinned ?? side;

  // the buttons of a simulation stay in reach: it begins below them
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const panel = ref.current;
      const root = panel?.closest(".excalidraw");
      const bar = root?.querySelector(".mms-scene-bar");
      if (!panel || !root) {
        return;
      }
      const own = panel.getBoundingClientRect();
      const other = bar?.getBoundingClientRect();
      const { top, height } = root.getBoundingClientRect();
      const isInTheWay =
        !!other &&
        other.left < own.right + GAP &&
        other.right > own.left - GAP &&
        other.bottom > top + TOP &&
        other.top < top + height / 2;
      panel.style.setProperty(
        "--mms-below",
        `${isInTheWay ? other.bottom + GAP - top - TOP : 0}px`,
      );
    };
    place();
    return api.onScrollChange(place);
  }, [api, at]);
  return (
    <div
      ref={ref}
      style={{ "--mms-taken": `${taken}px` } as React.CSSProperties}
      className={clsx("mms-physics Island", `is-${at}`)}
      role="region"
      aria-label={m.title}
    >
      <div className="mms-physics__head">
        <span>{m.title}</span>
        <button
          type="button"
          title={m.pin}
          aria-label={m.pin}
          aria-pressed={!!pinned}
          onClick={() => {
            held = pinned ? null : at;
            setPinned(held);
          }}
        >
          {PinIcon}
        </button>
        <button
          type="button"
          title={isFolded ? m.expand : m.collapse}
          aria-label={isFolded ? m.expand : m.collapse}
          aria-expanded={!isFolded}
          onClick={() => {
            folded = !isFolded;
            setFolded(folded);
          }}
        >
          {isFolded ? collapseDownIcon : collapseUpIcon}
        </button>
      </div>
      {!isFolded && children}
    </div>
  );
};
