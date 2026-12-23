import { createIcon } from "@excalidraw/excalidraw/components/icons";

const icon = (paths: React.ReactNode) =>
  createIcon(
    <g
      stroke="currentColor"
      fill="none"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths}
    </g>,
    { width: 24, height: 24, fill: "none" },
  );

/** a small box on the paper, and a large one */
export const padIcon = icon(
  <>
    <path d="M4 5h6v3H4zM3 12h18v8H3z" />
    <path d="M7 17.5c1.5-3 2.5-3 3 0s1.5 0 2.5-1.5 2-1 4.5 0" />
  </>,
);
export const backIcon = icon(<path d="M19 12H5M10 7l-5 5 5 5" />);
export const forwardIcon = icon(<path d="M5 12h14M14 7l5 5-5 5" />);
export const lineIcon = icon(<path d="M19 6v7H6M10 9l-4 4 4 4" />);
