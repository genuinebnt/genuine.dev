"use client";

import { useState, type ReactNode } from "react";

/**
 * A page frame whose rails fold into one on a tablet (M343): the content, and a slim strip that opens the rail beside it and
 * closes it again. On a phone and on a desktop the stylesheet ignores the strip and the frame is the usual `.ly-lay`.
 * The rails are the frame's own `.ly-lp` and `.ly-rp`; with both present they stack in the one column.
 */
export default function OneRailLayout({ className, label = "Panels", children }: { className?: string; label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`ly-lay one-rail${className ? ` ${className}` : ""}`} data-rail={open ? "open" : "closed"}>
      <button type="button" className="ly-railtoggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
          <path d="M10 2.5v11" />
        </svg>
        <span>{open ? "Close" : label}</span>
      </button>
      {children}
    </div>
  );
}
