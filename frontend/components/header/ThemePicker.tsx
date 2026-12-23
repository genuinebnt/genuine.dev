"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { usePhone } from "@/lib/phone";
import { useEffect, useRef, useState } from "react";
import { KeyHint } from "../KeyHint";
import IconButton from "../ui/IconButton";
import Sheet from "../ui/Sheet";
import { AppearancePanel, SceneryGallery } from "./AppearancePanel";
import { onOutsidePress } from "../../lib/outsidePress";

/** ⌘⇧L (Ctrl+Shift+L elsewhere), as the board's popover shows. */
function isAppearanceShortcut(e: KeyboardEvent) {
  return (e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "l";
}

type View = "look" | "scenery";
const TITLES: Record<View, string> = { look: "Appearance", scenery: "Scenery" };

/** The header's Appearance button: the reader's own look, in a popover, or a bottom sheet on a phone. */
export function ThemePicker() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("look");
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

  const toLook = () => setView("look");
  if (!open && view !== "look") toLook();

  // The control that changed the view has left with it; the sheet sees to this by itself.
  useEffect(() => {
    const popover = wrapRef.current?.querySelector<HTMLElement>(".thp-pop");
    if (!popover || popover.contains(document.activeElement)) return;
    popover.scrollTop = 0;
    popover.focus({ preventScroll: true });
  }, [view]);

  // The sheet closes itself; only the popover needs telling that it was left.
  useEffect(() => {
    if (!open || phone) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    // The colour field's popover is portalled out of the picker, so a press in it is still a press inside.
    const stop = onOutsidePress((target) => Boolean(wrapRef.current?.contains(target) || target.closest(".k-colour")), () => setOpen(false));
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stop();
    };
  }, [open, phone]);

  const panel = view === "scenery" ? <SceneryGallery /> : <AppearancePanel onScenery={() => setView("scenery")} />;

  return (
    <span className="thp-wrap" ref={wrapRef}>
      <IconButton label="Appearance" hint="appearance" open={open} onClick={() => setOpen((v) => !v)}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
          <path d="M8 2a6 6 0 0 0 0 12z" fill="currentColor" stroke="none" />
        </svg>
      </IconButton>
      {phone ? (
        <Sheet open={open} onClose={() => setOpen(false)} title={TITLES[view]} view={view} onBack={view === "scenery" ? toLook : undefined} className="look-sheet">
          {panel}
        </Sheet>
      ) : (
        open && (
          <div ref={leaveMotion} className="thp-pop" role="dialog" aria-label={TITLES[view]} tabIndex={-1}>
            <div className="thp-head">
              {view === "scenery" && (
                <IconButton label="Back" onClick={toLook}>
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M10 3.5 5.5 8l4.5 4.5" />
                  </svg>
                </IconButton>
              )}
              <b>{TITLES[view]}</b>
              <KeyHint>⌘⇧L</KeyHint>
            </div>
            {panel}
          </div>
        )
      )}
    </span>
  );
}
