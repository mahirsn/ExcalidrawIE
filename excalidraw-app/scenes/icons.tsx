/** ends it */
export const stopIcon = (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinejoin="round"
  >
    <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" />
  </svg>
);

/** back to where it began; not the arrow that takes back a drawing */
export const startIcon = (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M18 5.5v13l-9-6.5zM5.5 5.5v13" />
  </svg>
);

/** on, by one step */
export const stepIcon = (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M6 5.5v13l9-6.5zM18.5 5.5v13" />
  </svg>
);

/** a link that is broken: takes a control off what it is connected to */
export const unlinkIcon = (
  <svg
    aria-hidden="true"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.25"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="m11.25 5 .417-.833a2.946 2.946 0 1 1 4.166 4.166L15 9.167M5 10.833l-.833.834a2.946 2.946 0 1 0 4.166 4.166l.417-.833M7.5 12.5l1.25-1.25M11.25 8.75l1.25-1.25M3.333 6.667H5M6.667 3.333V5M16.667 13.333H15M13.333 16.667V15" />
  </svg>
);
