/** The ways in which light leaves a source, as pictures. */
import { icon } from "../simulations/icons";

/** What a thing is for light, as pictures. */
export const PARTS = {
  nothing: icon(
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m6 6 12 12" />
    </>,
  ),
  source: icon(
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7" />
    </>,
  ),
  mirror: icon(<path d="M9 3v18M9 6l5-3M9 11l5-3M9 16l5-3M9 21l5-3" />),
  glass: icon(<path d="M4 20 12 4l8 16zM9.5 14.5l2-4" />),
  lens: icon(<path d="M12 2.5c5 5.5 5 13.5 0 19-5-5.5-5-13.5 0-19z" />),
  object: icon(<path d="M12 21V4M6.5 9.5 12 4l5.5 5.5M7 21h10" />),
  screen: icon(<path d="M4 4h16v11H4zM12 15v5M8 20h8" />),
  wall: icon(
    <path d="M4 5h16v14H4zM4 9.7h16M4 14.3h16M12 5v4.7M8 9.7v4.6M16 9.7v4.6M12 14.3V19" />,
  ),
} as const;
export const turnIcon = icon(
  <path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />,
);
export const anglesIcon = icon(
  <path d="M20 19H4L16 6M11 19a8 8 0 0 0-2.3-5.2" />,
);

export const LIGHTS = {
  ray: icon(
    <>
      <circle cx="5" cy="12" r="1.5" />
      <path d="M8 12h13M17.5 8.5 21 12l-3.5 3.5" />
    </>,
  ),
  beam: icon(<path d="M4 4v16M7 6h14M7 12h14M7 18h14" />),
  fan: icon(
    <>
      <circle cx="4.5" cy="12" r="1.5" />
      <path d="M7.5 10.5 20 4M8 12h13M7.5 13.5 20 20" />
    </>,
  ),
  around: icon(
    <>
      <circle cx="12" cy="12" r="1.5" />
      <path d="M12 8V3M12 16v5M8 12H3M16 12h5M9 9 5.5 5.5M15 15l3.5 3.5M15 9l3.5-3.5M9 15l-3.5 3.5" />
    </>,
  ),
} as const;
