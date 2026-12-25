/** All elements, each where it belongs; a tap takes one. */
import { ELEMENTS, placeOf } from "./elements";
import { presetOf } from "./presets";

export const PeriodicTable = ({
  now,
  label,
  isTurkish,
  onChoose,
}: {
  now: string | null;
  label: string;
  isTurkish: boolean;
  onChoose: (symbol: string) => void;
}) => (
  <div className="mms-elements" role="group" aria-label={label}>
    <div>
      {ELEMENTS.map(({ number, symbol, name, turkish }) => {
        const [row, column] = placeOf(number);
        const said = `${number} ${isTurkish ? turkish : name}`;
        return (
          <button
            key={symbol}
            type="button"
            title={said}
            aria-label={said}
            aria-pressed={now === symbol}
            style={{
              gridRow: row,
              gridColumn: column,
              background: presetOf(symbol)!.color,
            }}
            onClick={() => onChoose(symbol)}
          >
            <small>{number}</small>
            {symbol}
          </button>
        );
      })}
    </div>
  </div>
);
