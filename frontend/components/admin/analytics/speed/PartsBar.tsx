import type { CSSProperties } from "react";
import { PART, msText } from "../../../../lib/admin/speed";
import { PARTS, type Parts } from "../../../../lib/speed/visit";

/** A part shorter than this is not drawn: under half a millisecond there is nothing to see. */
const SHORTEST_MS = 0.4;

/**
 * Where a wait went, as one bar as long as the wait is against `top`. `numbered` writes the time in each part that is wide enough
 * for it.
 */
export function PartsBar({ parts, top, numbered, thin }: { parts: Parts; top: number; numbered?: boolean; thin?: boolean }) {
  const shown = PARTS.filter((part) => parts[part] > SHORTEST_MS);
  return (
    <span className="spd-bar" data-thin={thin ? "" : undefined} role="img" aria-label={shown.map((part) => `${PART[part].name} ${msText(parts[part])}`).join(", ") || "No wait"}>
      {shown.map((part) => {
        const share = (parts[part] / top) * 100;
        return (
          <i key={part} style={{ "--c": PART[part].color, "--w": `${share}%` } as CSSProperties} data-tip={thin ? undefined : `${PART[part].name} ${msText(parts[part])}`}>
            {numbered && <span>{msText(parts[part])}</span>}
          </i>
        );
      })}
    </span>
  );
}

/** What each colour of the bars stands for. */
export function PartsKey() {
  return (
    <div className="spd-keys">
      {PARTS.map((part) => (
        <KeyItem key={part} color={PART[part].color} name={PART[part].name} />
      ))}
    </div>
  );
}

export function KeyItem({ color, name }: { color: string; name: string }) {
  return (
    <span>
      <i className="aiu-dot" style={{ "--c": color } as CSSProperties} />
      {name}
    </span>
  );
}
