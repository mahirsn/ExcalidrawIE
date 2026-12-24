/**
 * What happens to DNA in a cell, as animations: every thing in them is a
 * drawing with steps of its own (see animation/model.ts), and nothing here
 * is known to the engine.
 */
import type { Sample, SampleThing } from "./samples";

type Steps = NonNullable<SampleThing["animation"]>;

const COLORS: Record<string, string> = {
  A: "#ffc9c9",
  T: "#a5d8ff",
  U: "#d0bfff",
  G: "#b2f2bb",
  C: "#ffec99",
};
const NEW = "#e8590c";
const GREY = "#868e96";
const PARTNER: Record<string, string> = { A: "T", T: "A", G: "C", C: "G" };

const label = (
  id: string,
  text: string,
  x: number,
  y: number,
  more: Partial<SampleThing> = {},
): SampleThing => ({
  ...{ id, type: "text", x, y, text, size: 18, stroke: GREY },
  ...more,
});
const W = 44;
const H = 36;
/** A letter in its box: they move as one. */
const base = (
  id: string,
  letter: string,
  cx: number,
  cy: number,
  animation: Steps = [],
  stroke = "#1e1e1e",
): SampleThing[] => [
  {
    ...{ id, type: "rectangle", x: cx - W / 2, y: cy - H / 2 },
    ...{ width: W, height: H, fill: COLORS[letter], stroke, group: id },
    animation,
  },
  {
    ...{ id: `${id}-letter`, type: "text", x: cx - 6, y: cy - 12 },
    ...{ text: letter, size: 18, group: id },
  },
];
/** An enzyme: what it works on can be seen through it. */
const enzyme = (
  id: string,
  name: string,
  [x, y, width, height]: readonly [number, number, number, number],
  color: string,
  animation: Steps,
): SampleThing[] => [
  {
    ...{ id, type: "ellipse", x: x - width / 2, y: y - height / 2 },
    ...{ width, height, stroke: color, thick: 4, group: id, animation },
  },
  label(`${id}-name`, name, x - name.length * 4.6, y - height / 2 - 28, {
    ...{ stroke: color, group: id },
  }),
];
const HIDDEN = { at: 0, opacity: 0 };
const shown = (at: number, more = {}) => ({
  at,
  for: 0.4,
  opacity: 1,
  ...more,
});

// ---- replication ----

const TOP = "ATGCCTGA";
const HALF = TOP.length / 2;
const AT = (i: number) => 150 + i * (W + 6);
const MIDDLE = 260;
const APART = 100;
/** when the helicase is at a pair, in seconds */
const opens = (i: number) => (i < HALF ? 0.5 + i : 6 + i);
/** and when the late strand gets its base there, from the fork backwards */
const late = (i: number) =>
  i < HALF ? 5.2 + (HALF - 1 - i) * 0.9 : 14.6 + (TOP.length - 1 - i) * 0.9;

export const REPLICATION: Sample = {
  name: { en: "DNA replication", tr: "DNA eşlenmesi (replikasyon)" },
  width: 700,
  height: 560,
  stages: [
    { at: 0, name: "Sarmal açılır; kesintisiz zincir uzar" },
    { at: 5, name: "Birinci Okazaki parçası" },
    { at: 9.5, name: "Çatal ilerler" },
    { at: 14.4, name: "İkinci Okazaki parçası" },
    { at: 18.6, name: "Ligaz parçaları birleştirir" },
    { at: 21, name: "İki DNA: her birinin bir zinciri eski, biri yeni" },
  ],
  things: [
    label("five", "5′", 95, MIDDLE - 32),
    label("three", "3′", 95, MIDDLE + 8),
    label("three-end", "3′", 560, MIDDLE - 32),
    label("five-end", "5′", 560, MIDDLE + 8),
    ...[...TOP].flatMap((letter, i) => {
      const parts = { at: opens(i), for: 0.8 };
      const partner = PARTNER[letter];
      return [
        ...base(`old-${i}`, letter, AT(i), MIDDLE - H / 2, [
          { ...parts, by: [0, -APART] },
        ]),
        ...base(`other-${i}`, partner, AT(i), MIDDLE + H / 2, [
          { ...parts, by: [0, APART] },
        ]),
        // each comes from outside to the base it fits
        ...base(
          `lead-${i}`,
          letter,
          AT(i),
          MIDDLE + APART - H / 2,
          [
            HIDDEN,
            { at: 0, by: [30, -50] },
            shown(opens(i) + 0.8),
            { at: opens(i) + 0.8, for: 0.7, by: [-30, 50] },
          ],
          NEW,
        ),
        ...base(
          `late-${i}`,
          partner,
          AT(i),
          MIDDLE - APART + H / 2,
          [
            HIDDEN,
            { at: 0, by: [-30, 50] },
            shown(late(i)),
            { at: late(i), for: 0.7, by: [30, -50] },
          ],
          NEW,
        ),
      ];
    }),
    ...enzyme("helicase", "Helikaz", [AT(0) - W, MIDDLE, 60, 110], "#1971c2", [
      { at: 0, for: HALF, by: [HALF * (W + 6), 0], ease: "linear" },
      {
        ...{ at: 6 + HALF - 0.5, for: HALF, ease: "linear" },
        by: [HALF * (W + 6), 0],
      },
      { at: 14.2, for: 0.4, opacity: 0 },
    ]),
    ...enzyme(
      "ligase",
      "Ligaz",
      [(AT(HALF - 1) + AT(HALF)) / 2, MIDDLE - APART + H / 2, 70, 70],
      "#2f9e44",
      [
        HIDDEN,
        shown(18.8),
        { at: 19.2, for: 0.5, scale: 1.25, back: true, times: 2 },
        { at: 21.2, for: 0.4, opacity: 0 },
      ],
    ),
    {
      ...{ id: "bond", type: "line", stroke: "#2f9e44", thick: 6 },
      ...{ x: AT(HALF - 1) + W / 2 - 3, y: MIDDLE - APART + H / 2 },
      points: [
        [0, 0],
        [12, 0],
      ],
      animation: [HIDDEN, shown(20)],
    },
    label("key", "Turuncu kenar: yeni nükleotit", 40, 500, { stroke: NEW }),
    label(
      "left-out",
      "Primaz, öncüler ve DNA polimeraz çizilmemiştir.",
      40,
      525,
      {
        size: 14,
      },
    ),
  ],
};

// ---- transcription ----

const CODING = "ATGCCTGAATAG";
const RNA = [...CODING].map((letter) => (letter === "T" ? "U" : letter));
/** when the polymerase is at a base */
const reads = (i: number) => 1 + i;
const ROW = 300;

export const TRANSCRIPTION: Sample = {
  name: { en: "Transcription", tr: "Transkripsiyon: DNA'dan mRNA'ya" },
  width: 800,
  height: 460,
  stages: [
    { at: 0, name: "RNA polimeraz bağlanır" },
    { at: 1, name: "Kalıp zincir okunur, mRNA 5′ → 3′ uzar" },
    { at: 14.4, name: "mRNA ayrılır, DNA kapanır" },
  ],
  things: [
    label("coding", "5′", 60, ROW - 32),
    label("template", "3′", 60, ROW + 8),
    label("coding-end", "3′", 715, ROW - 32),
    label("template-end", "5′ kalıp", 715, ROW + 8),
    ...[...CODING].flatMap((letter, i) => [
      ...base(`coding-${i}`, letter, AT(i) - 40, ROW - H / 2, [
        { at: Math.max(0.2, reads(i) - 1), for: 0.6, by: [0, -60] },
        { at: reads(i) + 2.4, for: 0.6, by: [0, 60] },
      ]),
      ...base(`template-${i}`, PARTNER[letter], AT(i) - 40, ROW + H / 2),
      ...base(
        `rna-${i}`,
        RNA[i],
        AT(i) - 40,
        ROW - H / 2,
        [
          HIDDEN,
          { at: 0, by: [40, -40] },
          shown(reads(i)),
          { at: reads(i), for: 0.7, by: [-40, 40] },
          // it leaves the template where the polymerase has gone by
          { at: reads(i) + 1.7, for: 0.7, by: [0, -140] },
        ],
        NEW,
      ),
    ]),
    ...enzyme(
      "polymerase",
      "RNA polimeraz",
      [AT(0) - 40, ROW - 20, 170, 190],
      "#6741d9",
      [
        HIDDEN,
        shown(0),
        {
          ...{ at: 1, for: CODING.length - 1, ease: "linear" },
          by: [(CODING.length - 1) * (W + 6), 0],
        },
        { at: 13.2, for: 0.8, opacity: 0, by: [60, 0] },
      ],
    ),
    label("mrna", "mRNA 5′", 24, ROW - 170, {
      stroke: NEW,
      animation: [HIDDEN, shown(3.4)],
    }),
    label("mrna-end", "3′", 715, ROW - 170, {
      stroke: NEW,
      animation: [HIDDEN, shown(14.6)],
    }),
    label(
      "rule",
      "A–U, T–A, G–C, C–G eşleşir: RNA'da T yerine U vardır.",
      60,
      400,
    ),
  ],
};

// ---- translation ----

const CODONS = ["AUG", "CCU", "GAA", "UAG"];
const AMINO = ["Met", "Pro", "Glu"];
const AMINO_FILL = ["#ffd8a8", "#99e9f2", "#fcc2d7"];
const FITS: Record<string, string> = { A: "U", U: "A", G: "C", C: "G" };
const CODON = 3 * W + 6;
const CODON_AT = (i: number) => 220 + i * CODON;
const LINE = 400;
/** when the tRNA of a codon is there, and when the ribosome goes on after */
const comes = (i: number) => (i ? 2 + i * 4 : 1.6);
const bonds = (i: number) => comes(i) + 0.6;
const goes = (i: number) => comes(i) + 1.6;

export const TRANSLATION: Sample = {
  name: { en: "Translation", tr: "Translasyon: mRNA'dan proteine" },
  width: 860,
  height: 560,
  stages: [
    { at: 0, name: "Başlama: AUG kodonuna Met taşıyan tRNA gelir" },
    { at: 4.4, name: "Uzama: Pro gelir, peptit bağı kurulur" },
    { at: 8.4, name: "Uzama: Glu gelir, zincir uzar" },
    { at: 12.2, name: "Sonlanma: UAG dur kodonu, protein ayrılır" },
  ],
  things: [
    ...enzyme(
      "ribosome",
      "Ribozom",
      [CODON_AT(0) + CODON / 2, LINE - 60, 2 * CODON + 30, 250],
      "#6741d9",
      [
        HIDDEN,
        shown(0.2),
        { at: goes(1), for: 0.8, by: [CODON, 0] },
        { at: goes(2), for: 0.8, by: [CODON, 0] },
        { at: 15, for: 0.8, opacity: 0, by: [0, -40] },
      ],
    ),
    label("start", "mRNA 5′", 50, LINE - 12),
    label("end", "3′", 750, LINE - 12),
    ...CODONS.flatMap((codon, i) =>
      [...codon].flatMap((letter, k) =>
        base(`m-${i}-${k}`, letter, CODON_AT(i) + (k - 1) * W, LINE),
      ),
    ),
    ...CODONS.slice(0, 3).flatMap((codon, i): SampleThing[] => {
      const x = CODON_AT(i);
      const group = `trna-${i}`;
      const y = LINE - H;
      return [
        {
          ...{ id: group, type: "rectangle", x: x - 24, y: y - 98 },
          ...{ width: 48, height: 80, fill: "#e9ecef", group },
          animation: [
            HIDDEN,
            { at: 0, by: [160, -120] },
            shown(comes(i) - 1),
            { at: comes(i) - 1, for: 1, by: [-160, 120] },
            // the one before it leaves when the ribosome has gone on
            {
              ...{ at: i < 2 ? goes(i + 1) + 0.8 : 14, for: 0.9 },
              ...{ by: [-90, -60], opacity: 0 },
            },
          ],
        },
        label(`${group}-name`, "tRNA", x - 20, y - 70, { size: 16, group }),
        ...[...codon].flatMap((letter, k): SampleThing[] => {
          const [box, text] = base(
            `t-${i}-${k}`,
            FITS[letter],
            x + (k - 1) * W,
            y,
          );
          return [
            { ...box, animation: undefined, group },
            { ...text, group },
          ];
        }),
      ];
    }),
    ...AMINO.flatMap((name, i): SampleThing[] => {
      const [x, y] = [CODON_AT(i), LINE - H - 124];
      const id = `amino-${i}`;
      return [
        {
          ...{ id, type: "ellipse", x: x - 26, y: y - 26 },
          ...{ width: 52, height: 52, fill: AMINO_FILL[i], group: id },
          animation: [
            HIDDEN,
            { at: 0, by: [160, -120] },
            shown(comes(i) - 1),
            { at: comes(i) - 1, for: 1, by: [-160, 120] },
            // the chain is handed over to the one that came last
            ...[1, 2]
              .filter((next) => next > i)
              .map((next) => ({
                ...{ at: bonds(next), for: 0.8 },
                by: [CODON - 54, 0],
              })),
            { at: 14, for: 1.4, by: [0, -60] },
          ],
        },
        label(`${id}-name`, name, x - 15, y - 11, {
          ...{ size: 16, stroke: "#1e1e1e", group: id },
        }),
      ];
    }),
    ...enzyme(
      "release",
      "Salınma faktörü",
      [CODON_AT(3), LINE - 80, 80, 110],
      "#e03131",
      [
        HIDDEN,
        { at: 0, by: [120, -80] },
        shown(12.4),
        { at: 12.4, for: 1, by: [-120, 80] },
        { at: 15, for: 0.6, opacity: 0 },
      ],
    ),
    label("protein", "Met – Pro – Glu", 440, 120, {
      ...{ size: 20, stroke: "#1e1e1e" },
      animation: [HIDDEN, shown(15.6)],
    }),
    label(
      "anticodon",
      "tRNA'nın antikodonu, mRNA'nın kodonuyla eşleşir.",
      50,
      480,
    ),
  ],
};
