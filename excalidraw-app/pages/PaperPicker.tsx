/** The kinds of paper, each as it looks. */
import { PAPERS } from "./state";
import { isTemplate, templatePath } from "./templates";

import "./paperPicker.scss";

import type { pageMessages } from "./messages";
import type { Paper } from "./state";

/** a part of the page, so that its lines are seen in the small */
const PREVIEW = { width: 260, height: 320 };

const Preview = ({ paper }: { paper: Paper }) => {
  const { width, height } = PREVIEW;
  const whole = paper === "week" || paper === "cornell";
  const [w, h] = whole ? [794, 977] : [width, height];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {isTemplate(paper) && (
        <path
          d={templatePath(paper, w, h)}
          stroke="currentColor"
          strokeWidth={whole ? 4 : 0.5}
        />
      )}
      {paper === "dots" &&
        Array.from({ length: 80 }, (_, i) => (
          <circle
            key={i}
            cx={16 + (i % 8) * 32}
            cy={16 + Math.floor(i / 8) * 32}
            r="2.5"
          />
        ))}
      {(paper === "ruled" || paper === "grid") &&
        Array.from({ length: 9 }, (_, i) => (
          <rect key={i} y={(i + 1) * 32} width={width} height="2" />
        ))}
      {paper === "grid" &&
        Array.from({ length: 8 }, (_, i) => (
          <rect key={i} x={(i + 1) * 32} width="2" height={height} />
        ))}
    </svg>
  );
};

export const PaperPicker = ({
  messages: m,
  value,
  onChange,
}: {
  /** outside of the editor there is no language to ask for */
  messages: ReturnType<typeof pageMessages>;
  value: Paper | null;
  onChange: (paper: Paper) => void;
}) => {
  return (
    <div className="mms-papers" role="radiogroup" aria-label={m.paper}>
      {PAPERS.map((paper) => (
        <label key={paper} data-paper={paper}>
          <input
            type="radio"
            name="mms-paper"
            checked={paper === value}
            onChange={() => onChange(paper)}
          />
          <Preview paper={paper} />
          {m[paper]}
        </label>
      ))}
    </div>
  );
};
