/**
 * Paper with more on it than lines all over: as one path of thin bars, for
 * the screen and for the PDF.
 */
export const TEMPLATES = [
  "ruledNarrow",
  "ruledWide",
  "gridNarrow",
  "music",
  "checklist",
  "cornell",
  "week",
] as const;
export type Template = typeof TEMPLATES[number];

type Bar = readonly [x: number, y: number, width: number, height: number];

const THIN = 1.5;
const TOP = 64;
const SIDE = 48;

const range = (from: number, to: number, step: number) =>
  Array.from(
    { length: Math.max(0, Math.ceil((to - from) / step)) },
    (_, i) => Math.round((from + i * step) * 100) / 100,
  );

const level = (y: number, from: number, to: number): Bar => [
  from,
  y,
  to - from,
  THIN,
];
const upright = (x: number, from: number, to: number): Bar => [
  x,
  from,
  THIN,
  to - from,
];
const box = (x: number, y: number, width: number, height: number): Bar[] => [
  level(y, x, x + width),
  level(y + height - THIN, x, x + width),
  upright(x, y, y + height),
  upright(x + width - THIN, y, y + height),
];

const BARS: Record<Template, (width: number, height: number) => Bar[]> = {
  ruledNarrow: (width, height) =>
    range(TOP + 24, height, 24).map((y) => level(y, 0, width)),
  ruledWide: (width, height) =>
    range(TOP + 44, height, 44).map((y) => level(y, 0, width)),
  gridNarrow: (width, height) => [
    ...range(18, height, 18).map((y) => level(y, 0, width)),
    ...range(18, width, 18).map((x) => upright(x, 0, height)),
  ],
  // staves of five lines
  music: (width, height) =>
    range(TOP + 16, height - 60, 104).flatMap((top) =>
      range(top, top + 45, 11).map((y) => level(y, SIDE, width - SIDE)),
    ),
  checklist: (width, height) =>
    range(TOP + 12, height - 30, 44).flatMap((y) => [
      ...box(SIDE, y, 20, 20),
      level(y + 28, SIDE + 36, width - SIDE),
    ]),
  // a margin for questions, and room for a summary below
  cornell: (width, height) => {
    const margin = Math.round(width * 0.28);
    const summary = Math.round(height * 0.82);
    return [
      ...range(TOP + 32, summary - 8, 32).map((y) => level(y, margin, width)),
      level(TOP, 0, width),
      level(summary, 0, width),
      upright(margin, TOP, summary),
    ];
  },
  // seven days and notes
  week: (width, height) => {
    const gap = 16;
    const wide = (width - 2 * SIDE - gap) / 2;
    const high = (height - TOP - SIDE - 3 * gap) / 4;
    return range(0, 8, 1).flatMap((day) => {
      const x = SIDE + (day % 2) * (wide + gap);
      const y = TOP + Math.floor(day / 2) * (high + gap);
      return [...box(x, y, wide, high), level(y + 32, x, x + wide)];
    });
  },
};

export const isTemplate = (paper: string): paper is Template =>
  (TEMPLATES as readonly string[]).includes(paper);

/** What is printed on a page of this size, as the path of an SVG. */
export const templatePath = (
  template: Template,
  width: number,
  height: number,
) =>
  BARS[template](width, height)
    .map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}z`)
    .join("");
