/** The ways in which light leaves a source, as pictures. */
import { icon } from "../simulations/icons";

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
