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

/** a ball and the way it came */
export const trailIcon = icon(
  <>
    <circle cx="18" cy="8" r="3" />
    <path d="M3 6c1 8 8 13 13.5 6" strokeDasharray="2.5 2.5" />
  </>,
);

/** a ball and where it goes */
export const arrowIcon = icon(
  <>
    <circle cx="6" cy="17" r="3" />
    <path d="m8.5 14.5 10-9M12.5 5h6v6" />
  </>,
);
