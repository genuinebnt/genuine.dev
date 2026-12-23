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

/** The custom colour's field, with what contrast it ended up at in each mode it is for, so an adjusted pick is never a surprise. */
function CustomAccentRow({ hex, modes, onChange }: { hex: string; modes: ("dark" | "light")[]; onChange: (accent: string) => void }) {
  const tones = customAccent(hex);
  const adjusted = modes.some((mode) => tones[mode].adjusted);
  return (
    <div className="k-accent-custom">
      <ColorField value={hex} onChange={onChange} ariaLabel="Custom accent colour" />
      <small>
        {modes.map((mode) => `${mode === "dark" ? "Dark" : "Light"} ${tones[mode].ratio.toFixed(1)}:1`).join(" · ")}
        {adjusted ? " · adjusted to read" : ""}
      </small>
    </div>
  );
}

/**
 * The accent choices: the theme's own (an empty `accent`), a named one, or a colour of your own as hex. They are drawn for the
 * mode on show; `own` draws them for another mode instead, with the colour the theme's own accent has there.
 */
export function AccentSwatches({ label, accent, own, onChange }: { label: string; accent: string; own?: { light: boolean; colour: string }; onChange: (accent: string) => void }) {
  const customHex = isCustomAccent(accent) ? accent : null;
  return (
    <div>
      <div className="k-accents" role="group" aria-label={label} data-swatch-mode={own && (own.light ? "light" : "dark")}>
        <button type="button" className={accent === "" ? "on" : ""} style={own ? ({ "--sw": own.colour } as CSSProperties) : THEME_WHEEL} aria-label="Theme default" aria-pressed={accent === ""} onClick={() => onChange("")} />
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
      {customHex && <CustomAccentRow hex={customHex} modes={own ? [own.light ? "light" : "dark"] : ["dark", "light"]} onChange={onChange} />}
    </div>
  );
}
