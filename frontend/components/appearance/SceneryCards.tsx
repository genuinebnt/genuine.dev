import type { CSSProperties } from "react";
import { SCENERY_GROUPS, SCENERY_NAME, type Scenery } from "../../lib/festivals";

/** Home's own corner in one scenery. Plain is the page itself, with nothing on it. */
export function SceneryPicture({ scenery, light }: { scenery: Scenery; light: boolean }) {
  if (scenery === "plain") return <span className="sw2 thc-pic" style={{ "--tb": "var(--bg)", "--tf": "var(--fg)" } as CSSProperties} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="thc-pic" src={`/festivals/scene-${scenery}-${light ? "light" : "dark"}.webp`} width={800} height={310} alt="" />;
}

/** The scenery choices as small pictures, in groups (Appearance → Scenery, and Settings → Festivals). */
export function SceneryCards({ label, offered, light, value, onChange }: { label: string; offered: readonly Scenery[]; light: boolean; value: Scenery; onChange: (scenery: Scenery) => void }) {
  return (
    <div className="thp-groups" role="group" aria-label={label}>
      {SCENERY_GROUPS.map(({ name, scenery: group }) => (
        <div key={name} className="thp-fld">
          <span className="k-lab">{name}</span>
          <div className="thp-g" role="group" aria-label={name}>
            {group
              .filter((scenery) => offered.includes(scenery))
              .map((scenery) => (
                <button key={scenery} type="button" className={`thc${value === scenery ? " on" : ""}`} aria-pressed={value === scenery} onClick={() => onChange(scenery)}>
                  <SceneryPicture scenery={scenery} light={light} />
                  <b>
                    <span>{SCENERY_NAME[scenery]}</span>
                  </b>
                </button>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}
