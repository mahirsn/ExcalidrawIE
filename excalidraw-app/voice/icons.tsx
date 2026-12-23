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

export const playIcon = icon(<path d="M7 4.5v15l12-7.5z" />);
export const pauseIcon = icon(<path d="M8 5v14M16 5v14" strokeWidth="2.5" />);
export const stopIcon = icon(
  <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />,
);
export const recordIcon = icon(
  <circle cx="12" cy="12" r="6" fill="#e03131" stroke="none" />,
);
export const listIcon = icon(
  <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
);
export const backIcon = icon(<path d="M11 6 5 12l6 6M19 6l-6 6 6 6" />);
export const forwardIcon = icon(<path d="m13 6 6 6-6 6M5 6l6 6-6 6" />);
