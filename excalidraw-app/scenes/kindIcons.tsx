/** What each control looks like, small: for the list to choose one from. */
import type { ReactNode } from "react";

import type { Kind } from "./controls";

const SHAPES: Record<Kind, ReactNode> = {
  slider: (
    <>
      <path d="M3 12h7M16 12h5" />
      <circle cx="13" cy="12" r="3" />
    </>
  ),
  toggle: (
    <>
      <rect x="3" y="7" width="18" height="10" rx="5" />
      <circle cx="16" cy="12" r="2.5" />
    </>
  ),
  checkbox: (
    <>
      <rect x="5" y="5" width="14" height="14" rx="2" />
      <path d="m9 12 2.5 2.5L15.5 10" />
    </>
  ),
  button: (
    <>
      <rect x="3" y="7" width="18" height="10" rx="3" />
      <path d="M9 12h6" />
    </>
  ),
  radio: (
    <>
      <circle cx="6" cy="7.5" r="2.5" />
      <circle cx="6" cy="16.5" r="2.5" />
      <path d="M6 7.5v0M12 7.5h8M12 16.5h8" />
    </>
  ),
  dropdown: (
    <>
      <rect x="3" y="7" width="18" height="10" rx="2" />
      <path d="m13.5 11 2 2 2-2" />
    </>
  ),
  number: (
    <>
      <rect x="3" y="7" width="18" height="10" rx="2" />
      <path d="M7 10v4M10 14h4" />
    </>
  ),
  stepper: <path d="M4 12h6M14 12h6M17 9v6" />,
  xy: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 14h16M10 4v16" />
      <circle cx="10" cy="14" r="1.5" />
    </>
  ),
  knob: (
    <>
      <circle cx="12" cy="12" r="7" />
      <path d="m12 12 3.5-4" />
    </>
  ),
  value: <path d="M4 17h16M7 7l2-1v7M13 6h4l-3 3.5a2 2 0 1 1-1 3" />,
  progress: (
    <>
      <rect x="3" y="9" width="18" height="6" rx="3" />
      <path d="M6 12h7" />
    </>
  ),
  gauge: <path d="M4 16a8 8 0 0 1 16 0M12 16l3.5-5" />,
  graph: <path d="M4 4v16h16M7 16l4-6 3 3 5-7" />,
  table: <path d="M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14" />,
  stopwatch: (
    <>
      <circle cx="12" cy="13.5" r="6.5" />
      <path d="M12 13.5V10M10 4h4" />
    </>
  ),
  ruler: <path d="M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4" />,
  axes: <path d="M6 20V4M4 6l2-2 2 2M4 18h16M18 16l2 2-2 2M13 10h.01" />,
  protractor: <path d="M4 18h16M4 18 15 6M11.5 18a7 7 0 0 0-2.4-5.3" />,
  field: (
    <path d="M4 7h6M8 5l2 2-2 2M14 7h6M18 5l2 2-2 2M4 17h6M8 15l2 2-2 2M14 17h6M18 15l2 2-2 2" />
  ),
};

export const KindIcon = ({ kind }: { kind: Kind }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {SHAPES[kind]}
  </svg>
);
