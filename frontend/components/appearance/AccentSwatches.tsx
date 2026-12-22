"use client";

import type { CSSProperties } from "react";
import { customAccent } from "../../lib/accentCustom";
import { ACCENT_PRESETS, isCustomAccent, type AccentPreset } from "../../lib/theme";
import { ColorField } from "../ui/ColorField";

const LABELS: Record<AccentPreset, string> = {
  red: "Red",
  teal: "Teal",
  orange: "Orange",
  blue: "Blue",
  purple: "Purple",
  yellow: "Yellow",
  copper: "Copper",
  rose: "Rose",
  sky: "Sky",
};

const THEME_WHEEL = { "--sw": "conic-gradient(var(--acc), var(--vio), var(--grn), var(--acc))" } as CSSProperties;
const STARTER_CUSTOM_ACCENT = "#4f8cff";

/** The custom colour's field, with what contrast it ended up at so an adjusted pick is never a surprise. */
function CustomAccentRow({ hex, onChange }: { hex: string; onChange: (accent: string) => void }) {
  const { dark, light } = customAccent(hex);
  const adjusted = dark.adjusted || light.adjusted;
  return (
    <div className="k-accent-custom">
      <ColorField value={hex} onChange={onChange} ariaLabel="Custom accent colour" />
      <small>
        Dark {dark.ratio.toFixed(1)}:1 · Light {light.ratio.toFixed(1)}:1{adjusted ? " · adjusted to read" : ""}
      </small>
    </div>
  );
}

/** The accent choices: the theme's own (an empty `accent`), a named one, or a colour of your own as hex. */
export function AccentSwatches({ label, accent, onChange }: { label: string; accent: string; onChange: (accent: string) => void }) {
  const customHex = isCustomAccent(accent) ? accent : null;
  return (
    <div>
      <div className="k-accents" role="group" aria-label={label}>
        <button type="button" className={accent === "" ? "on" : ""} style={THEME_WHEEL} aria-label="Theme default" aria-pressed={accent === ""} onClick={() => onChange("")} />
        {ACCENT_PRESETS.map((name) => (
          <button key={name} type="button" data-accent-swatch={name} className={accent === name ? "on" : ""} aria-label={LABELS[name]} aria-pressed={accent === name} onClick={() => onChange(name)} />
        ))}
        <button
          type="button"
          data-accent-swatch="custom"
          className={customHex ? "on" : ""}
          style={customHex ? ({ "--sw": customHex } as CSSProperties) : undefined}
          aria-label="Custom colour"
          aria-pressed={customHex !== null}
          onClick={() => onChange(customHex ?? STARTER_CUSTOM_ACCENT)}
        />
      </div>
      {customHex && <CustomAccentRow hex={customHex} onChange={onChange} />}
    </div>
  );
}
