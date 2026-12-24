"use client";

import type { CSSProperties } from "react";
import ScrollStrip from "./ScrollStrip";

/** A segmented choice (`.seg`). */
export default function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  color,
  mono,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
  color?: string;
  mono?: boolean;
}) {
  return (
    <ScrollStrip selected={value}>
      <div className={`k-seg wide${mono ? " mono" : ""}`} role="radiogroup" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            className={option.value === value ? "on" : ""}
            style={option.value === value && color ? ({ "--c": color } as CSSProperties) : undefined}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </ScrollStrip>
  );
}
