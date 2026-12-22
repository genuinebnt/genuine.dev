"use client";

import { stepRightWidth, WIDTH_LIMITS, type PanelSide } from "../../lib/editor/panelWidths";

/**
 * The draggable edge of a side panel. Arrow keys nudge it, Home and End take it to its narrowest and
 * widest, so the width is reachable without a pointer; double-click restores the default.
 */
export function PanelGrip({ side, width, onResize, onResizing }: { side: PanelSide; width: number; onResize: (side: PanelSide, width: number | null, final?: boolean) => void; onResizing: (on: boolean) => void }) {
  const [min, max] = WIDTH_LIMITS[side];
  // The left panel grows rightwards, the right panel leftwards.
  const direction = side === "left" ? 1 : -1;
  return (
    <div
      className={`ed-grip ${side}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize the ${side} panel`}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onDoubleClick={() => onResize(side, null)}
      onKeyDown={(event) => {
        if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          return onResize(side, event.key === "Home" ? min : max, true);
        }
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const toward = (event.key === "ArrowRight" ? 1 : -1) * direction;
        // The right panel moves between its three widths; the left one by a few pixels.
        onResize(side, side === "right" ? stepRightWidth(width, toward as 1 | -1) : width + (event.shiftKey ? 40 : 12) * toward, true);
      }}
      onPointerDown={(event) => {
        event.preventDefault();
        const startX = event.clientX;
        const startWidth = width;
        let latest = startWidth;
        onResizing(true);
        const move = (moved: PointerEvent) => {
          latest = startWidth + (moved.clientX - startX) * direction;
          onResize(side, latest);
        };
        const stop = () => {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", stop);
          window.removeEventListener("pointercancel", stop);
          onResizing(false);
          onResize(side, latest, true);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", stop);
        // A touch the system takes over never lifts, and the panel would stay in the drag.
        window.addEventListener("pointercancel", stop);
      }}
    />
  );
}
