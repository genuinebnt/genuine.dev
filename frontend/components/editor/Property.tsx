"use client";

import type { ReactNode } from "react";

/**
 * One line of the inspector's sheet: what it is on the left, its value on the right, edited where it stands. `tip` says what the
 * setting does: on hover with a mouse, written under the value where there is only a finger. `tall` puts the value under the label,
 * for text that needs the whole width; `end` then sits at the end of the label's line.
 */
export function Property({ label, htmlFor, tip, tall = false, missing = false, end, children }: { label: string; htmlFor?: string; tip?: string; tall?: boolean; missing?: boolean; end?: ReactNode; children: ReactNode }) {
  const name = (
    <>
      {label}
      {missing && <i className="miss" role="img" aria-label="still to add" />}
    </>
  );
  return (
    <div className={`ed-prop${tall ? " tall" : ""}`}>
      <div className="ed-prop-l">
        {htmlFor ? (
          <label htmlFor={htmlFor} data-tip={tip}>
            {name}
          </label>
        ) : (
          <span data-tip={tip}>{name}</span>
        )}
        {end}
      </div>
      <div className="ed-prop-v">
        {children}
        {tip && <span className="ed-prop-tip">{tip}</span>}
      </div>
    </div>
  );
}
