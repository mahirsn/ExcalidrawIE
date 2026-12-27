/** What can be switched on in a scene, as pictures. */
import { icon } from "../simulations/icons";

export const speedIcon = icon(
  <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2" />,
);
export const editIcon = icon(<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />);
/** a flag where it starts */
export const beginIcon = icon(<path d="M6 21V4M6 4h11l-2.5 4 2.5 4H6" />);
export const defaultsIcon = icon(<path d="M4 5v5h5M4.5 10a8 8 0 1 1-.5 4" />);
/** a scene that is only its shapes again */
export const detachIcon = icon(
  <path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8.5 14.5l3.5-6 3.5 6z" />,
);

export const SETTINGS = {
  trails: icon(
    <>
      <circle cx="18.5" cy="7" r="2.5" />
      <path d="M4 19c1 0 2-.3 3-1M10 15.5c1-1 1.8-2.2 2.5-3.2M14.3 10c.4-.5.8-1 1.3-1.4" />
    </>,
  ),
  arrows: icon(
    <>
      <circle cx="6" cy="16" r="3" />
      <path d="M8.5 13.8 19 5M13 5h6v6" />
    </>,
  ),
  walls: icon(<path d="M4 4h16v16H4zM8 8h8v8H8z" />),
  fieldLines: icon(
    <>
      <circle cx="12" cy="12" r="2" />
      <path d="M12 7V3M12 21v-4M7 12H3M21 12h-4M8.5 8.5 5.6 5.6M15.5 15.5l2.9 2.9M15.5 8.5l2.9-2.9M8.5 15.5l-2.9 2.9" />
    </>,
  ),
  potentials: icon(
    <>
      <circle cx="12" cy="12" r="2" />
      <circle cx="12" cy="12" r="5.5" />
      <circle cx="12" cy="12" r="9" />
    </>,
  ),
  autoplay: icon(<path d="M12 3a9 9 0 1 0 9 9M10 8.5v7l5.5-3.5zM16 3h5v5" />),
  loop: icon(
    <path d="M4 12V9.5a3 3 0 0 1 3-3h12M16 3.5l3 3-3 3M20 12v2.5a3 3 0 0 1-3 3H5M8 20.5l-3-3 3-3" />,
  ),
} as const;
