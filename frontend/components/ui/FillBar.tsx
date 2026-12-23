import type { CSSProperties } from "react";

interface Props {
  /** How far it goes, 0 to 1. `null` while nobody can say yet: the fill slides along the track. */
  fraction: number | null;
  /** Said to a screen reader. Leave it out where the words beside the bar already say the same. */
  label?: string;
  /** The colour of the fill. Without one it takes the card's own (`--c`), then the accent. */
  color?: string;
  /** `knob` is the large bar with a dot at the end of its fill, `edge` lies along the lower edge of the card it is in. */
  kind?: "knob" | "edge";
}

/**
 * Every small bar on the site: how much of something is read, sent, used or done. It eases to a new value by itself.
 * How far you are in the thing you are reading or hearing is `ProgressLine`, the one that themes dress.
 * With a name and a value above it, use `Meter`.
 */
export default function FillBar({ fraction, label, color, kind }: Props) {
  const filled = fraction === null ? undefined : Math.min(1, Math.max(0, fraction));
  return (
    <span
      className={["k-fill", kind, fraction === null && "busy"].filter(Boolean).join(" ")}
      style={{ "--filled": filled, "--fill-c": color } as CSSProperties}
      {...(label
        ? { role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": filled === undefined ? undefined : Math.round(filled * 100) }
        : { "aria-hidden": true })}
    />
  );
}
