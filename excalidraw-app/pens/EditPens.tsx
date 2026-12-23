/** Which pens are in the bar, and in which order. */
import { CloseIcon } from "@excalidraw/excalidraw/components/icons";

import { eyeIcon, hiddenIcon, PEN_ICONS, upIcon } from "./icons";
import { usePenMessages } from "./messages";
import { hiddenPens, movePen, togglePen } from "./pens";

import type { PenType } from "./pens";

export const EditPens = ({
  order,
  onChange,
  onClose,
}: {
  order: readonly PenType[];
  onChange: (order: PenType[]) => void;
  onClose: () => void;
}) => {
  const m = usePenMessages();
  const row = (type: PenType, at: number) => (
    <li key={type} data-pen={type} className={at < 0 ? "is-hidden" : undefined}>
      {PEN_ICONS[type]}
      <span>{m[type].split(":")[0]}</span>
      {at >= 0 &&
        ([-1, 1] as const).map((by) => (
          <button
            key={by}
            type="button"
            className={by > 0 ? "is-down" : undefined}
            title={by < 0 ? m.earlier : m.later}
            aria-label={by < 0 ? m.earlier : m.later}
            disabled={!order[at + by]}
            onClick={() => onChange(movePen(order, type, by))}
          >
            {upIcon}
          </button>
        ))}
      <button
        type="button"
        title={at < 0 ? m.showPen : m.hidePen}
        aria-label={at < 0 ? m.showPen : m.hidePen}
        aria-pressed={at >= 0}
        disabled={at >= 0 && order.length === 1}
        onClick={() => onChange(togglePen(order, type))}
      >
        {at < 0 ? hiddenIcon : eyeIcon}
      </button>
    </li>
  );
  return (
    <div className="mms-pens__edit Island" role="dialog" aria-label={m.edit}>
      <header>
        <span>{m.edit}</span>
        <button
          type="button"
          title={m.done}
          aria-label={m.done}
          onClick={onClose}
        >
          {CloseIcon}
        </button>
      </header>
      <ul>
        {order.map(row)}
        {hiddenPens(order).map((type) => row(type, -1))}
      </ul>
    </div>
  );
};
