import type { PenType } from "./pens";

const icon = (children: React.ReactNode) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

export const PEN_ICONS: Record<PenType, React.ReactNode> = {
  ballpoint: icon(
    <>
      <path d="m14 6 7 7-4 4" />
      <path d="M5.83 18.17a2.83 2.83 0 0 0 4 0L20.41 7.59a2 2 0 0 0 0-2.83l-1.17-1.17a2 2 0 0 0-2.83 0L5.83 14.17a2.83 2.83 0 0 0 0 4z" />
      <path d="m4 20 1.77-1.77" />
    </>,
  ),
  fountain: icon(
    <>
      <path d="M12 21 7 12l2-7h6l2 7z" />
      <path d="M12 21v-7" />
      <circle cx="12" cy="12.5" r="1.5" />
      <path d="M8.5 2.5h7" />
    </>,
  ),
  pencil: icon(
    <>
      <path d="M4 20h4L18.5 9.5a2.83 2.83 0 1 0-4-4L4 16z" />
      <path d="m13.5 6.5 4 4" />
    </>,
  ),
  brush: icon(
    <>
      <path d="M3 21v-4a4 4 0 1 1 4 4z" />
      <path d="M21 3A16 16 0 0 0 8.2 13.2" />
      <path d="M21 3a16 16 0 0 1-10.2 12.8" />
      <path d="M10.6 9a9 9 0 0 1 4.4 4.4" />
    </>,
  ),
  highlighter: icon(
    <>
      <path d="M3 19h4L17.5 8.5a2.83 2.83 0 1 0-4-4L3 15z" />
      <path d="m12.5 5.5 4 4" />
      <path d="m4.5 13.5 4 4" />
      <path d="M21 15v4h-8l4-4z" />
    </>,
  ),
};

export const starIcon = icon(
  <path d="m12 17.75-6.17 3.24 1.18-6.87-5-4.87 6.9-1L12 2l3.09 6.25 6.9 1-5 4.87 1.18 6.87z" />,
);
