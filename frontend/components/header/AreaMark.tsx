import type { CSSProperties } from "react";
import type { HeaderArea } from "../../lib/navigation";

/** One 16-grid line drawing per area, in anneal's icon language (1.4 stroke, round caps). */
const AREA_ICONS: Partial<Record<HeaderArea, string>> = {
  writing: "M4 1.5h5.5L13 5v9.5H4zM9.5 1.5V5H13M6.2 8.2h4.6M6.2 10.8h4.6",
  series: "M8 2 1.5 5.2 8 8.4l6.5-3.2zM1.5 8.2 8 11.4l6.5-3.2M1.5 11.2 8 14.4l6.5-3.2",
  wiki: "M8 4.2C6.6 3.2 4.8 2.8 2 2.8v9.6c2.8 0 4.6.4 6 1.4 1.4-1 3.2-1.4 6-1.4V2.8c-2.8 0-4.6.4-6 1.4zM8 4.2v9.6",
  explore:
    "M5.8 4.6 10 5.5M11 7.7 8.2 10.4M4.6 5.9 6.3 10M4 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  library: "M2.5 2.5h11v4h-11zM2.5 9.5h11v4h-11z",
  analytics: "M2.5 13.5h11M4.5 11V7M8 11V3.5M11.5 11V8.5",
  settings:
    "M6.9 1.5h2.2l.4 1.8 1.2.5 1.6-1 1.5 1.5-1 1.6.5 1.2 1.8.4v2.2l-1.8.4-.5 1.2 1 1.6-1.5 1.5-1.6-1-1.2.5-.4 1.8H6.9l-.4-1.8-1.2-.5-1.6 1-1.5-1.5 1-1.6-.5-1.2-1.8-.4V6.9l1.8-.4.5-1.2-1-1.6 1.5-1.5 1.6 1 1.2-.5zM8 10.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z",
};

/**
 * What leads an area's tab (the Header board): the current area shows its read-progress ring when it
 * has progress to show; every other area, and an area with none, shows its icon in its own colour.
 */
export function AreaMark({ id, ring, color, current }: { id: HeaderArea; ring: number; color: string; current: boolean }) {
  if (current && ring > 0) {
    return <span className="hd-ring" style={{ "--p": ring, "--c": color } as CSSProperties} aria-hidden="true" />;
  }
  const path = AREA_ICONS[id];
  if (!path) return null;
  return (
    <svg className="hd-aicon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
