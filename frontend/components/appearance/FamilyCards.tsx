import type { CSSProperties } from "react";
import { resolveFamily, type ThemeFamily } from "../../lib/theme";
import { PALETTE_BY_KEY } from "../../lib/themePalettes";

/** The theme choices as small pictures of themselves in one mode (Themes board): the header's picker and the owner's default looks. */
export function FamilyCards({ label, families, light, value, onChange }: { label: string; families: ThemeFamily[]; light: boolean; value: string; onChange: (family: string) => void }) {
  return (
    <div className="thp-g" role="group" aria-label={label}>
      {families.map((family) => {
        const palette = PALETTE_BY_KEY[resolveFamily(family.key, light)];
        return (
          <button key={family.key} type="button" className={`thc${value === family.key ? " on" : ""}`} aria-pressed={value === family.key} onClick={() => onChange(family.key)}>
            <span className="sw2" style={{ "--tb": palette?.bg, "--tf": palette?.text, "--ta": palette?.acc } as CSSProperties}>
              <i />
            </span>
            <b>
              <span>{family.name}</span>
              <small>{family.mood}</small>
            </b>
          </button>
        );
      })}
    </div>
  );
}
