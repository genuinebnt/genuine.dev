import type { CSSProperties } from "react";

/**
 * A fixed progress bar (board 42, M457) for a value that does not change while shown: the label names the unit
 * ("2,201 reads", "1 of 3 parts"), `fraction` (0 to 1) is how far the fill goes. A bar that eases uses `SmoothFill`.
 */
export default function Meter({ label, value, fraction, color }: { label: string; value?: string; fraction: number; color?: string }) {
  const clamped = Math.min(1, Math.max(0, fraction));
  return (
    <div className="k-rdbar" style={color ? ({ "--c": color } as CSSProperties) : undefined} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(clamped * 100)}>
      <div className="t">
        <span>{label}</span>
        {value && <b>{value}</b>}
      </div>
      <i style={{ "--p": clamped } as CSSProperties}>
        <u />
      </i>
    </div>
  );
}
