"use client";

import { useMemo } from "react";
import { qrModules } from "../../lib/qr";

const QUIET_ZONE = 2;

/**
 * A scannable code for a link. Always dark on white, whatever the theme: phone cameras read that most reliably. A link too long
 * to draw shows nothing, and the caller still offers the link itself.
 */
export default function QrCode({ value, label, size = 96 }: { value: string; label: string; size?: number }) {
  const drawn = useMemo(() => {
    try {
      const grid = qrModules(value);
      let path = "";
      grid.forEach((row, y) =>
        row.forEach((dark, x) => {
          if (dark) path += `M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z`;
        }),
      );
      return { path, side: grid.length + QUIET_ZONE * 2 };
    } catch {
      return null;
    }
  }, [value]);
  if (!drawn) return null;
  return (
    <svg className="k-qr" width={size} height={size} viewBox={`0 0 ${drawn.side} ${drawn.side}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={drawn.side} height={drawn.side} fill="#fff" rx="1" />
      <path d={drawn.path} fill="#000" />
    </svg>
  );
}
