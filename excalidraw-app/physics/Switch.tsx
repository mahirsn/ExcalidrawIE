/** What is on or off: a row to tap, its state at the end. */
export const Switch = ({
  label,
  icon,
  isOn,
  onChange,
}: {
  label: string;
  icon?: React.ReactNode;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}) => (
  <button
    type="button"
    role="switch"
    className="mms-switch"
    aria-checked={isOn}
    onClick={() => onChange(!isOn)}
  >
    {icon}
    {label}
    <i />
  </button>
);
