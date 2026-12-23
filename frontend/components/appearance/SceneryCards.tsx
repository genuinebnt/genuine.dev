import type { CSSProperties } from "react";
import { SCENERY_NAME, type Scenery } from "../../lib/festivals";

/** The scenery choices as small pictures of Home (Appearance, and Settings → Festivals). Plain is the page itself, with nothing on it. */
export function SceneryCards({ label, offered, light, value, onChange }: { label: string; offered: readonly Scenery[]; light: boolean; value: Scenery; onChange: (scenery: Scenery) => void }) {
  return (
    <div className="thp-g" role="group" aria-label={label}>
      {offered.map((scenery) => (
        <button key={scenery} type="button" className={`thc${value === scenery ? " on" : ""}`} aria-pressed={value === scenery} onClick={() => onChange(scenery)}>
          {scenery === "plain" ? (
            <span className="sw2 thc-pic" style={{ "--tb": "var(--bg)", "--tf": "var(--fg)" } as CSSProperties} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="thc-pic" src={`/festivals/scene-${scenery}-${light ? "light" : "dark"}.webp`} width={480} height={186} alt="" />
          )}
          <b>
            <span>{SCENERY_NAME[scenery]}</span>
          </b>
        </button>
      ))}
    </div>
  );
}
