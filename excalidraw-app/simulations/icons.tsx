export const icon = (children: React.ReactNode) => (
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

/** A finger touching a point. */
export const interactIcon = icon(
  <>
    <path d="M9 13.5V6.75a1.5 1.5 0 0 1 3 0V12" />
    <path d="M12 11.25a1.5 1.5 0 0 1 3 0V12.5" />
    <path d="M15 12.25a1.5 1.5 0 0 1 3 0V16a5.5 5.5 0 0 1-5.5 5.5h-1A5.5 5.5 0 0 1 7 19l-2.6-4.2a1.5 1.5 0 0 1 2.5-1.65L9 15.5" />
    <path d="M6.2 8.6a4.75 4.75 0 1 1 8.6 0" />
  </>,
);

export const pauseIcon = icon(<path d="M8.5 5.5v13M15.5 5.5v13" />);

export const playIcon = icon(<path d="M7.5 5v14l11.5-7z" />);
