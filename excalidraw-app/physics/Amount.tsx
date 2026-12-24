/** An exact number of a rule, in its unit, and a slider for trying it out. */
import { useEffect, useState } from "react";

import { LIMITS } from "./rules";

export type Numeric = keyof typeof LIMITS;

/**
 * The unit of each number that can be set by hand, and how far its slider
 * goes: what is of use in a drawing. The number itself goes as far as LIMITS.
 */
const SCALES: Partial<
  Record<
    Numeric,
    { unit?: string; from: number; to: number; step?: number; log?: true }
  >
> = {
  mass: { unit: "kg", from: 0.01, to: 1000, log: true },
  density: { unit: "kg/m³", from: 1, to: 20_000, log: true },
  bounce: { from: 0, to: 1, step: 0.01 },
  friction: { from: 0, to: 2, step: 0.01 },
  stiffness: { unit: "N/m", from: 1, to: 2000, log: true },
  motorSpeed: { unit: "rad/s", from: -20, to: 20, step: 0.1 },
  hingeFriction: { unit: "N·m", from: 0, to: 50, step: 0.1 },
  teeth: { from: 3, to: 60, step: 1 },
  charge: { unit: "µC", from: -200, to: 200, step: 1 },
  magnetic: { unit: "T", from: -40_000, to: 40_000, step: 100 },
  electricY: { unit: "V/m", from: -2_000_000, to: 2_000_000, step: 10_000 },
  magnet: { unit: "A·m²", from: -50_000, to: 50_000, step: 100 },
  current: { unit: "A", from: -100_000, to: 100_000, step: 100 },
  gravity: { unit: "m/s²", from: 0, to: 25, step: 0.01 },
};

export const isNumeric = (rule: string): rule is Numeric => rule in SCALES;

/** as people read it: no more digits than are worth something */
const written = (value: number) => String(Number(value.toPrecision(3)));

export const Amount = ({
  rule,
  value,
  label,
  onChange,
}: {
  rule: Numeric;
  /** none is set: nothing is claimed */
  value: number | undefined;
  label: string;
  onChange: (value: number) => void;
}) => {
  const { unit, from, to, step, log } = SCALES[rule]!;
  const [least, most] = LIMITS[rule];
  const shown = value === undefined ? "" : written(value);
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);

  const number = Number(text.trim().replace(",", "."));
  const isGood = !!text.trim() && number >= least && number <= most;
  const enter = () => {
    if (!isGood) {
      setText(shown);
    } else if (text !== shown) {
      onChange(rule === "teeth" ? Math.round(number) : number);
    }
  };
  const [start, end] = log ? [Math.log10(from), Math.log10(to)] : [from, to];
  const at = log ? Math.log10(Math.max(number, from)) : number;

  return (
    <>
      {value !== undefined && (
        <input
          type="range"
          className="mms-physics__slider"
          aria-label={label}
          min={start}
          max={end}
          step={log ? 0.01 : step}
          value={isGood ? at : start}
          onChange={({ target }) => {
            const next = Number(target.value);
            setText(written(log ? 10 ** next : next));
          }}
          // it begins again with the new number: once, when it is let go
          onPointerUp={enter}
          onKeyDown={(event) => event.stopPropagation()}
          onKeyUp={enter}
          onBlur={enter}
        />
      )}
      <label className="mms-physics__amount">
        <input
          type="text"
          inputMode="decimal"
          aria-label={unit ? `${label} (${unit})` : label}
          value={text}
          placeholder="–"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Enter") {
              event.currentTarget.blur();
            }
          }}
          onBlur={enter}
        />
        {unit}
      </label>
    </>
  );
};
