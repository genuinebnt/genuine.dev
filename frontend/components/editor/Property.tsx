"use client";

import type { ReactNode } from "react";
import { SheetIcon, type SheetIconName } from "./SheetIcon";

/**
 * One row of the inspector: what it is, small, over its value, which is edited where it stands; the whole row is the field. `tip`
 * says what the setting does: on hover with a mouse, written under the value where there is only a finger. `tall` gives the value
 * the row's full width under the icon, for text; `end` sits at the end of the label's line.
 */
export function Property({
  label,
  htmlFor,
  tip,
  icon,
  tone,
  tall = false,
  missing = false,
  end,
  children,
}: {
  label: string;
  htmlFor?: string;
  tip?: string;
  icon?: SheetIconName;
  /** The icon's colour, when the value has one of its own. */
  tone?: string;
  tall?: boolean;
  missing?: boolean;
  end?: ReactNode;
  children: ReactNode;
}) {
  const name = (
    <>
      {label}
      {missing && <i className="miss" role="img" aria-label="still to add" />}
    </>
  );
  return (
    <div className={`ed-prop${tall ? " tall" : ""}${icon ? " has-ic" : ""}`}>
      {icon && <SheetIcon name={icon} tone={tone} />}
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
