import type { Outfit } from "../../../../lib/festivals";
import { ICON_BOX, MIDDLE } from "../../../../lib/festival/icon";
import { ICONS } from "../../../../lib/festival/icons";

/** A theme's own sign: the same one the browser's tab wears. */
export const OutfitPicture = ({ outfit }: { outfit: Outfit }) => (
  <svg viewBox={ICON_BOX} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICONS[outfit].shapes.map(({ d, fill, line, width, turn }, i) => (
      <path key={i} d={d} fill={fill} stroke={line} strokeWidth={width} transform={turn ? `rotate(${turn} ${MIDDLE.x} ${MIDDLE.y})` : undefined} />
    ))}
  </svg>
);
