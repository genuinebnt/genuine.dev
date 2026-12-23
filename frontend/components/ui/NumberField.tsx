"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { digitsOnly, stepDigits } from "@/lib/numberField";

/** Replaces the browser number input for whole numbers: no browser spinner; Arrow Up/Down step. */
export function NumberField({ id, value, onChange, ariaLabel, min = 0, placeholder, width }: { id?: string; value: string; onChange: (value: string) => void; ariaLabel: string; min?: number; placeholder?: string; width?: number }) {
  return (
    <input {...fieldProps("number")}
      id={id}
      className="k-inp mono"
      aria-label={ariaLabel}
      placeholder={placeholder}
      style={width ? { width } : undefined}
      value={value}
      onChange={(event) => onChange(digitsOnly(event.target.value))}
      onKeyDown={(event) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        onChange(stepDigits(value, event.key === "ArrowUp" ? 1 : -1, min));
      }}
    />
  );
}
