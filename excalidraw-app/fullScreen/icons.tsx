import { createIcon } from "@excalidraw/excalidraw/components/icons";

/** the corners of the full screen, turned inwards */
export const leaveIcon = createIcon(
  <g
    stroke="currentColor"
    fill="none"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M9 4v3a2 2 0 0 1 -2 2h-3M15 4v3a2 2 0 0 0 2 2h3" />
    <path d="M9 20v-3a2 2 0 0 0 -2 -2h-3M15 20v-3a2 2 0 0 1 2 -2h3" />
  </g>,
  { width: 24, height: 24, fill: "none" },
);
