"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { usePhone } from "@/lib/phone";
import { useEffect, useRef, useState } from "react";
import { KeyHint } from "../KeyHint";
import IconButton from "../ui/IconButton";
import Sheet from "../ui/Sheet";
import { AppearancePanel } from "./AppearancePanel";

/** ⌘⇧L (Ctrl+Shift+L elsewhere), as the board's popover shows. */
function isAppearanceShortcut(e: KeyboardEvent) {
  return (e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "l";
}

/** The header's Appearance button: the reader's own look, in a popover, or a bottom sheet on a phone. */
export function ThemePicker() {
  const [open, setOpen] = useState(false);
  const phone = usePhone();
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if (!isAppearanceShortcut(e)) return;
      e.preventDefault();
      setOpen((v) => !v);
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  // The sheet closes itself; only the popover needs telling that it was left.
  useEffect(() => {
    if (!open || phone) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onPointer = (e: MouseEvent) => {
      const target = e.target as Element;
      // The colour field's popover is portalled out of the picker, so a click in it is still a click inside.
      if (!wrapRef.current?.contains(target) && !target.closest(".k-colour")) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [open, phone]);

  return (
    <span className="thp-wrap" ref={wrapRef}>
      <IconButton label="Appearance" hint="appearance" open={open} onClick={() => setOpen((v) => !v)}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
          <path d="M8 2a6 6 0 0 0 0 12z" fill="currentColor" stroke="none" />
        </svg>
      </IconButton>
      {phone ? (
        <Sheet open={open} onClose={() => setOpen(false)} title="Appearance" className="thp-sheet">
          <AppearancePanel />
        </Sheet>
      ) : (
        open && (
          <div ref={leaveMotion} className="thp-pop" role="dialog" aria-label="Appearance">
            <div className="thp-head">
              <b>Appearance</b>
              <KeyHint>⌘⇧L</KeyHint>
            </div>
            <AppearancePanel />
          </div>
        )
      )}
    </span>
  );
}
