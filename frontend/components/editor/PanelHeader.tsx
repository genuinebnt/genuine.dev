"use client";

import type { ReactNode } from "react";
import type { EditorSession } from "./useEditorSession";

/**
 * The one header both side panels share (Refresh30, M310): a 40px row with the panel's title or tabs
 * and the collapse button at its end, « on the left panel and » on the right.
 */
export function PanelHeader({ session, side, className = "", actions, children }: { session: EditorSession; side: "left" | "right"; className?: string; /** Buttons that sit before the collapse button. */ actions?: ReactNode; children: ReactNode }) {
  const { dispatchLayout } = session;
  return (
    <div className={`ed-ph ${side} ${className}`.trim()} data-tile={`editor-${side}-header`}>
      {children}
      {actions}
      <button type="button" className="x" onClick={() => dispatchLayout({ type: side === "left" ? "toggleLeft" : "toggleRight" })} aria-label={`Collapse the ${side} panel`} data-tip={side === "left" ? "Collapse ⌘\\" : "Collapse ⌥⌘\\"}>
        {side === "left" ? "«" : "»"}
      </button>
    </div>
  );
}
