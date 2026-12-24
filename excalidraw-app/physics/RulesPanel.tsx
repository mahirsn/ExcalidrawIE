/** How one thing of a scene behaves: what it is, how heavy, how bouncy. */
import {
  collapseDownIcon,
  collapseUpIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useState } from "react";

import { halfOf } from "../fields/magnets";

import { Amount, isNumeric } from "./Amount";

import { DENSITY } from "./materials";
import { STRONG } from "./setRules";

import { massOf } from "./scene";

import type { Messages } from "./messages";
import type { Rules } from "./rules";
import type { Link, Scene, XY } from "./scene";

/** µC and V/m, that do about as much as weight does */
const CHARGED = 50;
const PUSHING = 400_000;
/** A·m² and A, that do so too */
const MAGNET = 10_000;
const CURRENT = 20_000;

/** what can be set by a tap; the rest is told by numbers */
type Rule =
  | "behaves"
  | "fixed"
  | "weight"
  | "density"
  | "bounce"
  | "friction"
  | "stiffness"
  | "gravity"
  | "motorSpeed"
  | "hingeFriction"
  | "teeth"
  | "charge"
  | "magnetic"
  | "magnet"
  | "current"
  | "electricY";
type Row = {
  rule: Rule;
  now: Rules[keyof Rules];
  /** `isOn`: of more than one at a time */
  choices: [label: string, value: Rules[keyof Rules], isOn?: boolean][];
  /** kg, where it can be told exactly */
  mass?: number;
};

const aroundMiddle = (points: readonly XY[]) => {
  const [xs, ys] = [0, 1].map((i) => points.map((point) => point[i]));
  const [x, y] = [xs, ys].map(
    (all) => (Math.min(...all) + Math.max(...all)) / 2,
  );
  return points.map((point): XY => [point[0] - x, point[1] - y]);
};

/** The places where a line can be fixed: where nothing else holds it. */
const fixedRow = (link: Link, m: Messages): Row[] => {
  const { from, to, path } = link;
  const [[ax, ay], [bx, by]] = [from.at, to.at];
  // as it is seen, not as it was drawn
  const names =
    Math.abs(ax - bx) > Math.abs(ay - by)
      ? [m.left, m.right]
      : [m.top, m.bottom];
  const [first, last] = (
    Math.abs(ax - bx) > Math.abs(ay - by) ? ax < bx : ay < by
  )
    ? names
    : [names[1], names[0]];
  const now = [
    ...(from.body === null && !from.free && !from.hung ? [0] : []),
    ...(link.pins ?? []),
    ...(to.body === null && !to.free && !to.hung ? [1] : []),
  ];
  const at = (label: string, share: number): Row["choices"][number] => [
    label,
    now.includes(share)
      ? now.filter((one) => one !== share)
      : [...now, share].sort((a, b) => a - b),
    now.includes(share),
  ];
  const choices = [
    ...(from.body === null && !from.hung ? [at(first, 0)] : []),
    ...(link.type === "rope" && path.length ? [at(m.middle, 0.5)] : []),
    ...(to.body === null && !to.hung ? [at(last, 1)] : []),
  ].sort(([a], [b]) => order(a, m) - order(b, m));
  return choices.length ? [{ rule: "fixed", now, choices }] : [];
};
const order = (label: string, m: Messages) =>
  label === m.middle ? 1 : label === m.left || label === m.top ? 0 : 2;

const rowsOf = (scene: Scene, id: string, m: Messages): Row[] => {
  const friction = (rules: Rules): Row => ({
    rule: "friction",
    now: rules.friction ?? 0.5,
    choices: [
      [m.slippery, 0],
      [m.normal, 0.5],
      [m.grippy, 1.2],
    ],
  });
  const bounce = (rules: Rules, usual: number): Row => ({
    rule: "bounce",
    now: rules.bounce ?? usual,
    choices: [
      [m.none, 0],
      [m.little, 0.4],
      [m.much, 1],
    ],
  });
  /** what a shape may be */
  const asShape: Row["choices"] = [
    [m.moves, "moves"],
    [m.stays, "stays"],
    [m.fluid, "fluid"],
    [m.hinge, "hinge"],
    [m.field, "field"],
  ];
  const pin = scene.pins?.find((one) => one.id === id);
  if (pin) {
    const { motorSpeed, hingeFriction = 0 } = pin.rules;
    return [
      { rule: "behaves", now: "hinge", choices: asShape },
      {
        rule: "motorSpeed",
        now: motorSpeed,
        choices: [
          [m.none, undefined],
          [m.slow, 1],
          [m.fast, 5],
        ],
      },
      // a motor has the last word
      ...(motorSpeed === undefined
        ? [
            {
              rule: "hingeFriction" as const,
              now: hingeFriction,
              choices: [
                [m.none, 0],
                [m.little, 0.5],
                [m.much, 5],
              ] as Row["choices"],
            },
          ]
        : []),
    ];
  }
  const fluid = scene.fluids?.find((one) => one.id === id);
  if (fluid) {
    return [
      { rule: "behaves", now: "fluid", choices: asShape },
      {
        rule: "density",
        now: fluid.rules.density ?? DENSITY.water,
        choices: [
          [m.oil, DENSITY.oliveOil],
          [m.water, DENSITY.water],
          [m.mercury, DENSITY.mercury],
        ],
      },
    ];
  }
  const zone = scene.fields?.find((one) => one.id === id);
  if (zone) {
    const { magnetic = 0, electricY = 0 } = zone.rules;
    return [
      { rule: "behaves", now: "field", choices: asShape },
      {
        ...{ rule: "magnetic", now: magnetic },
        choices: [
          [m.none, 0],
          [m.out, STRONG],
          [m.into, -STRONG],
        ],
      },
      {
        ...{ rule: "electricY", now: electricY },
        choices: [
          [m.none, 0],
          [m.up, PUSHING],
          [m.down, -PUSHING],
        ],
      },
    ];
  }
  const charge = (rules: Rules): Row => ({
    ...{ rule: "charge", now: rules.charge ?? 0 },
    choices: [
      [m.negative, -CHARGED],
      [m.none, 0],
      [m.positive, CHARGED],
    ],
  });
  /** a box can be a magnet, a circle a wire that is seen from its end */
  const magnet = (
    rules: Rules,
    corners: readonly XY[],
    isRound: boolean,
  ): Row => {
    if (isRound) {
      return {
        ...{ rule: "current", now: rules.current ?? 0 },
        choices: [
          [m.none, 0],
          [m.out, CURRENT],
          [m.into, -CURRENT],
        ],
      };
    }
    // as it is read: from the left, or from above
    const [x, y] = halfOf(corners, null);
    const first = (Math.abs(y) > Math.abs(x) ? y : x) < 0 ? MAGNET : -MAGNET;
    return {
      ...{ rule: "magnet", now: rules.magnet ?? 0 },
      choices: [
        [m.none, 0],
        ["N–S", first],
        ["S–N", -first],
      ],
    };
  };
  const body = scene.bodies.find(({ ids }) => ids.includes(id));
  if (body) {
    const { rules } = body;
    const index = scene.bodies.indexOf(body);
    const hangs = scene.links.some(
      ({ type, from, to }) =>
        type === "rod" && (from.body === index || to.body === index),
    );
    return [
      {
        rule: "behaves",
        now: "moves",
        choices: asShape,
      },
      // whether it floats is up to what it is made of
      scene.fluids
        ? {
            rule: "density",
            mass: massOf(
              rules.density === undefined && rules.weight === undefined
                ? { ...body, rules: { density: DENSITY.oak, ...rules } }
                : body,
            ),
            // a mass that was said counts before it
            now:
              rules.mass !== undefined
                ? undefined
                : rules.density ??
                  (rules.weight === undefined ? DENSITY.oak : undefined),
            choices: [
              [m.pine, DENSITY.pine],
              [m.oak, DENSITY.oak],
              [m.ice, DENSITY.ice],
              [m.iron, DENSITY.iron],
            ],
          }
        : {
            rule: "weight",
            mass: massOf(body),
            now:
              rules.mass === undefined && rules.density === undefined
                ? rules.weight ?? 1
                : undefined,
            choices: [
              [m.light, 0.2],
              [m.normal, 1],
              [m.heavy, 5],
            ],
          },
      bounce(rules, hangs ? 1 : 0.4),
      friction(rules),
      charge(rules),
      magnet(rules, body.corners, body.radius !== null),
      // two that touch turn each other: as many teeth as fit around it
      ...(body.radius !== null &&
      scene.pins?.some((one) => one.body === index && one.on === null)
        ? [
            {
              rule: "teeth" as const,
              now: rules.teeth,
              choices: [
                [m.none, undefined],
                [
                  m.yes,
                  rules.teeth ?? Math.max(3, Math.round(body.radius / 5)),
                ],
              ] as Row["choices"],
            },
          ]
        : []),
    ];
  }
  const asLine: Row["choices"] = [
    [m.rod, "rod"],
    [m.rope, "rope"],
    [m.spring, "spring"],
    [m.ground, "stays"],
  ];
  const link = scene.links.find((one) => one.id === id);
  if (link?.over) {
    // over a wheel it can only be a rope
    return [];
  }
  if (link) {
    return [
      { rule: "behaves", now: link.type, choices: asLine },
      ...fixedRow(link, m),
      ...(link.type === "spring"
        ? [
            {
              rule: "stiffness" as const,
              now: link.rules.stiffness ?? 20,
              choices: [
                [m.soft, 8],
                [m.normal, 20],
                [m.stiff, 100],
              ] as Row["choices"],
            },
          ]
        : []),
    ];
  }
  const ground = scene.grounds.find((one) => one.id === id);
  if (!ground) {
    return [];
  }
  return [
    ...(ground.shape
      ? [
          {
            rule: "behaves" as const,
            now: "stays" as const,
            choices: asShape,
          },
        ]
      : !ground.closed
      ? // any line can be a rod, a rope or a spring
        [
          {
            rule: "behaves" as const,
            now: "stays" as const,
            choices: asLine,
          },
        ]
      : []),
    bounce(ground.rules, 0),
    friction(ground.rules),
    ...(ground.shape
      ? [
          charge(ground.rules),
          magnet(ground.rules, aroundMiddle(ground.points), !!ground.round),
        ]
      : []),
  ];
};

/** What pulls everything down. */
const gravityRow = ({ bodies, links }: Scene, m: Messages): Row => ({
  rule: "gravity",
  now: (bodies[0] ?? links[0]).rules.gravity ?? 9.81,
  choices: [
    [m.none, 0],
    [m.moon, 1.62],
    [m.earth, 9.81],
    [m.jupiter, 24.79],
  ],
});

const KINDS = {
  mechanical: ["bounce", "friction", "stiffness", "teeth"],
  electrical: ["charge", "magnet", "current"],
} as const;
type Kind = keyof typeof KINDS;
/** fewer rows than this are seen at a glance */
const MANY = 5;
/** what was opened stays so for the next thing that is tapped */
const kept: Partial<Record<Kind, boolean>> = {};

const RuleRow = ({
  row: { rule, now, choices, mass },
  messages: m,
  onChange,
}: {
  row: Row;
  messages: Messages;
  onChange: (rules: Rules) => void;
}) => (
  <div role="group" aria-label={m[rule]} data-rule={rule}>
    <span>{m[rule]}</span>
    {choices.map(([label, value, isOn = value === now]) => (
      <button
        key={label}
        type="button"
        aria-pressed={isOn}
        onClick={() => value !== now && onChange({ [rule]: value })}
      >
        {label}
      </button>
    ))}
    {mass !== undefined ? (
      <Amount
        rule="mass"
        value={mass}
        label={m.massName}
        onChange={(next) => onChange({ mass: next })}
      />
    ) : (
      isNumeric(rule) && (
        <Amount
          rule={rule}
          value={typeof now === "number" ? now : undefined}
          label={m[rule]}
          onChange={(next) => onChange({ [rule]: next })}
        />
      )
    )}
  </div>
);

/** `id`: of one thing, or null for the whole scene. */
export const RulesPanel = ({
  scene,
  id,
  messages: m,
  onChange,
}: {
  scene: Scene;
  id: string | null;
  messages: Messages;
  onChange: (rules: Rules) => void;
}) => {
  const [opened, setOpened] = useState(kept);
  const rows = id === null ? [gravityRow(scene, m)] : rowsOf(scene, id, m);
  const kindOf = ({ rule }: Row) =>
    rows.length < MANY
      ? undefined
      : (Object.keys(KINDS) as Kind[]).find((kind) =>
          (KINDS[kind] as readonly string[]).includes(rule),
        );
  const show = (row: Row) => (
    <RuleRow key={row.rule} row={row} messages={m} onChange={onChange} />
  );
  return (
    <div className="mms-physics__rules">
      {rows.filter((row) => !kindOf(row)).map(show)}
      {(Object.keys(KINDS) as Kind[]).map((kind) => {
        const own = rows.filter((row) => kindOf(row) === kind);
        if (!own.length) {
          return null;
        }
        // what has a charge, or is a magnet, shows it
        const isOpen =
          opened[kind] ??
          (kind === "mechanical" || own.some(({ now }) => !!now));
        return (
          <section key={kind} data-kind={kind}>
            <button
              type="button"
              className="mms-physics__kind"
              aria-expanded={isOpen}
              onClick={() => {
                kept[kind] = !isOpen;
                setOpened({ ...kept });
              }}
            >
              {m[kind]}
              {isOpen ? collapseUpIcon : collapseDownIcon}
            </button>
            {isOpen && own.map(show)}
          </section>
        );
      })}
    </div>
  );
};
