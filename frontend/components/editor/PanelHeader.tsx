"use client";

import type { ReactNode } from "react";
import type { EditorSession } from "./useEditorSession";
import LineIcon from "../ui/LineIcon";
import { runAction } from "../../lib/actions/registry";

/**
 * The one header both side panels share (Refresh30, M310): a 40px row with the panel's title or tabs
 * and the collapse button at its end, pointing at the edge the panel goes to.
 */
export function PanelHeader({ session, side, className = "", actions, children }: { session: EditorSession; side: "left" | "right"; className?: string; /** Buttons that sit before the collapse button. */ actions?: ReactNode; children: ReactNode }) {
  return (
    <div className={`ed-ph ${side} ${className}`.trim()} data-tile={`editor-${side}-header`}>
      {children}
      {actions}
      <button type="button" className="x" onClick={() => void runAction("editor.togglePanel", { side })} aria-label={`Collapse the ${side} panel`} data-tip={side === "left" ? "Collapse ⌘\\" : "Collapse ⌥⌘\\"}>
        <LineIcon name={side === "left" ? "collapseLeft" : "collapseRight"} />
      </button>
    </div>
  );
}
