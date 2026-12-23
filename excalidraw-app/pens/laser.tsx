/**
 * How the laser looks. The editor draws its trail as a path of an SVG, so its
 * colours are set by style alone; a dot in place of a trail is our own.
 */
import { useExcalidrawContainer } from "@excalidraw/excalidraw/components/App.context";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { atom, useAtom, useAtomValue } from "../app-jotai";

import { usePenMessages } from "./messages";

import "./laser.scss";

const LASER_TYPES = ["line", "outlined", "dot"] as const;
/** the first is the one of the editor */
const COLORS = ["#ff0000", "#2f9e44", "#1971c2", "#f08c00"];
const RAINBOW = "rainbow";
const RAINBOW_ID = "mms-laser-rainbow";

type Laser = { type: typeof LASER_TYPES[number]; color: string };

const STORAGE_KEY = "mms-laser";

const load = (): Laser => {
  let saved: Partial<Laser> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
  } catch {
    // as if nothing was chosen
  }
  return {
    type: LASER_TYPES.find((type) => type === saved?.type) ?? "line",
    color:
      [...COLORS, RAINBOW].find((color) => color === saved?.color) ?? COLORS[0],
  };
};

const stateAtom = atom<Laser>(load());
const laserAtom = atom(
  (get) => get(stateAtom),
  (get, set, change: Partial<Laser>) => {
    const next = { ...get(stateAtom), ...change };
    set(stateAtom, next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // a full storage only costs the choice of this session
    }
  },
);

const ICONS = {
  line: (
    <path
      d="M3 15c5-9 8 5 18-6"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      fill="none"
    />
  ),
  outlined: (
    <>
      <path
        d="M4 15c5-9 8 5 16-6"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M4 15c5-9 8 5 16-6"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </>
  ),
  dot: <circle cx="12" cy="12" r="5" fill="currentColor" />,
};

export const LaserBar = () => {
  const m = usePenMessages();
  const [laser, setLaser] = useAtom(laserAtom);
  return (
    <div
      className="mms-pens mms-laser-bar Island"
      role="toolbar"
      aria-label={m.laser}
    >
      {LASER_TYPES.map((type) => (
        <button
          key={type}
          type="button"
          className="mms-pens__option"
          data-laser={type}
          title={m.laserType[type]}
          aria-label={m.laserType[type]}
          aria-pressed={type === laser.type}
          onClick={() => setLaser({ type })}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {ICONS[type]}
          </svg>
        </button>
      ))}
      <div className="mms-pens__colors">
        {[...COLORS, RAINBOW].map((color) => {
          const name = color === RAINBOW ? m.rainbow : m.color(color);
          return (
            <button
              key={color}
              type="button"
              data-laser-color={color}
              title={name}
              aria-label={name}
              aria-pressed={color === laser.color}
              onClick={() => setLaser({ color })}
            >
              <b
                style={{
                  background:
                    color === RAINBOW
                      ? "conic-gradient(red, orange, yellow, lime, cyan, blue, magenta, red)"
                      : color,
                }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
};

/** Follows the pointer: a finger while it is down, a pen or mouse always. */
const Dot = ({
  container,
  rainbow,
}: {
  container: HTMLElement;
  rainbow: boolean;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const show = (event: PointerEvent) => {
      const dot = ref.current;
      if (!dot || !event.isPrimary) {
        return;
      }
      const onCanvas =
        event.target instanceof Element &&
        event.target.matches("canvas.interactive");
      const box = container.getBoundingClientRect();
      dot.style.translate = `${event.clientX - box.left}px ${
        event.clientY - box.top
      }px`;
      dot.classList.toggle("is-shown", onCanvas);
    };
    const hide = (event: PointerEvent) => {
      if (event.type !== "pointerup" || event.pointerType === "touch") {
        ref.current?.classList.remove("is-shown");
      }
    };
    const shows = ["pointerdown", "pointermove"] as const;
    const hides = ["pointerup", "pointercancel", "pointerleave"] as const;
    // before the editor, which may keep an event for itself
    shows.forEach((type) => container.addEventListener(type, show, true));
    hides.forEach((type) => container.addEventListener(type, hide));
    return () => {
      shows.forEach((type) => container.removeEventListener(type, show, true));
      hides.forEach((type) => container.removeEventListener(type, hide));
    };
  }, [container]);
  return (
    <div
      ref={ref}
      className={`mms-laser-point${rainbow ? " is-rainbow" : ""}`}
      aria-hidden="true"
    />
  );
};

export const LaserLook = () => {
  const { container } = useExcalidrawContainer();
  const { type, color } = useAtomValue(laserAtom);
  const isActive = useUIAppState().activeTool.type === "laser";
  const rainbow = color === RAINBOW;

  useEffect(() => {
    if (!container) {
      return;
    }
    container.dataset.mmsLaser = type;
    container.style.setProperty(
      "--mms-laser",
      rainbow ? `url(#${RAINBOW_ID})` : color,
    );
    return () => {
      delete container.dataset.mmsLaser;
      container.style.removeProperty("--mms-laser");
    };
  }, [container, type, color, rainbow]);

  if (!container) {
    return null;
  }
  return createPortal(
    <>
      {rainbow && (
        <svg className="mms-laser-colors" aria-hidden="true">
          <linearGradient
            id={RAINBOW_ID}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="0"
            x2="600"
            y2="0"
            spreadMethod="repeat"
          >
            {[0, 60, 120, 180, 240, 300, 360].map((hue) => (
              <stop
                key={hue}
                offset={hue / 360}
                stopColor={`hsl(${hue} 100% 50%)`}
              />
            ))}
            {isActive && (
              <animateTransform
                attributeName="gradientTransform"
                type="translate"
                from="0"
                to="600"
                dur="2s"
                repeatCount="indefinite"
              />
            )}
          </linearGradient>
        </svg>
      )}
      {isActive && type === "dot" && (
        <Dot container={container} rainbow={rainbow} />
      )}
    </>,
    container,
  );
};
