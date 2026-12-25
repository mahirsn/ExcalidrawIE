/** What a drawn thing can be for each kind of simulation, as pictures. */
import { icon } from "../simulations/icons";

/** a flask with something in it */
export const matterIcon = icon(
  <>
    <path d="M9 3h6M10 3v6.5L4.8 18a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 9.5V3" />
    <path d="M7.5 14.5h9" />
  </>,
);

/** an atom */
export const physicsIcon = icon(
  <>
    <circle cx="12" cy="12" r="1" />
    <ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(45 12 12)" />
    <ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-45 12 12)" />
  </>,
);

const mechanics = icon(
  <>
    <path d="M3 20.5h18L3 8z" />
    <circle cx="13" cy="8.5" r="3" />
  </>,
);
const hands = icon(
  <>
    <path d="M12 3v18M3 12h18" />
    <path d="m9.5 5.5 2.5-2.5 2.5 2.5M9.5 18.5 12 21l2.5-2.5M5.5 9.5 3 12l2.5 2.5M18.5 9.5 21 12l-2.5 2.5" />
  </>,
);
const itself = icon(
  <>
    <circle cx="16" cy="12" r="5" />
    <path d="M3 8h6M2 12h6M3 16h6" />
  </>,
);
const light = icon(
  <>
    <path d="M12 5 4.5 18.5h15z" />
    <path d="m2 14 6-2.5M15.5 11.5l6.5 1M16.5 13l5 3" />
  </>,
);
const waves = icon(
  <path d="M2 9c2.5-4 5-4 7.5 0s5 4 7.5 0 3.5-3.5 5-2.5M2 17c2.5-4 5-4 7.5 0s5 4 7.5 0 3.5-3.5 5-2.5" />,
);
const circuit = icon(<path d="M2 12h4l1.5-4 3 8 3-8 3 8 1.5-4h4" />);
const gas = icon(
  <>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <circle cx="8" cy="8.5" r="1" />
    <circle cx="15.5" cy="7" r="1" />
    <circle cx="12" cy="13" r="1" />
    <circle cx="7" cy="17" r="1" />
    <circle cx="17" cy="16" r="1" />
  </>,
);
const heat = icon(
  <path d="M12 2.5c.5 4-4.5 6-4.5 11a4.5 4.5 0 0 0 9 .5c0-2-1-3-1.5-4.5-1 .5-1.5 1.5-1.5 2.5C12 9 13.5 6 12 2.5zM5 21.5h14" />,
);

export const ICONS = {
  ...{ mechanics, light, heat, waves, gas, circuit, itself, hands },
};
