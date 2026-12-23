import FillBar from "./FillBar";

/**
 * A bar with its name and its value above it (board 42, M457). The label names the unit ("2,201 reads", "1 of 3 parts"),
 * `fraction` (0 to 1) is how far the fill goes.
 * `flat` drops the knob: a share that nobody can drag (board 47) must not look like a slider.
 */
export default function Meter({ label, value, fraction, color, flat }: { label: string; value?: string; fraction: number; color?: string; flat?: boolean }) {
  const percent = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
  return (
    <div className="k-rdbar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <div className="t">
        <span>{label}</span>
        {value && <b>{value}</b>}
      </div>
      <FillBar fraction={fraction} color={color} kind={flat ? undefined : "knob"} />
    </div>
  );
}
