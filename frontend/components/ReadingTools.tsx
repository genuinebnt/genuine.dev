"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getToken } from "../lib/auth";
import { readReadingPrefs, writeReadingPrefs, type ReadingPrefs } from "../lib/siteExtras";

const WIDTHS: { id: ReadingPrefs["proseWidth"]; label: string; glyph: string }[] = [
  { id: "narrow", label: "Narrow", glyph: "N" },
  { id: "default", label: "Default", glyph: "D" },
  { id: "wide", label: "Wide", glyph: "W" },
];

function SlidersIcon() {
  return (
    <svg className="rd-fab-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3" />
      <path d="M1 14h6M9 8h6M17 16h6" />
    </svg>
  );
}
function FocusIcon() {
  return (
    <svg className="rd-icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M3 7V4a1 1 0 0 1 1-1h3M17 3h3a1 1 0 0 1 1 1v3M21 17v3a1 1 0 0 1-1 1h-3M7 21H4a1 1 0 0 1-1-1v-3" />
    </svg>
  );
}
function EditIcon() {
  return (
    <svg className="rd-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

/**
 * Floating reader controls on article pages: a speed-dial that opens a vertical
 * bar of circular buttons — reading width, focus mode, and an inline Edit for
 * admins. Mirrors `writeReadingPrefs` (shared with ⌘K + admin settings).
 */
export function ReadingTools({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [prefs, setPrefs] = useState<ReadingPrefs | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAuthed(!!getToken());
    setPrefs(readReadingPrefs());
    const sync = () => setPrefs(readReadingPrefs());
    window.addEventListener("reading-prefs-updated", sync);
    return () => window.removeEventListener("reading-prefs-updated", sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!prefs) return null;

  return (
    <div className={`reading-dial-wrap${open ? " is-open" : ""}`} ref={wrapRef}>
      <div className="reading-dial" role="menu" aria-hidden={!open}>
        {authed && (
          <Link
            href={`/admin/edit/${slug}`}
            className="rd-btn"
            role="menuitem"
            title="Edit"
            tabIndex={open ? 0 : -1}
          >
            <EditIcon />
          </Link>
        )}
        <button
          type="button"
          className={`rd-btn${prefs.focusMode ? " active" : ""}`}
          role="menuitemcheckbox"
          aria-checked={prefs.focusMode}
          title="Focus mode"
          tabIndex={open ? 0 : -1}
          onClick={() => writeReadingPrefs({ focusMode: !prefs.focusMode })}
        >
          <FocusIcon />
        </button>
        <span className="rd-sep" aria-hidden />
        {WIDTHS.map((w) => (
          <button
            key={w.id}
            type="button"
            className={`rd-btn rd-width${prefs.proseWidth === w.id ? " active" : ""}`}
            role="menuitemradio"
            aria-checked={prefs.proseWidth === w.id}
            title={`${w.label} width`}
            tabIndex={open ? 0 : -1}
            onClick={() => writeReadingPrefs({ proseWidth: w.id })}
          >
            {w.glyph}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={`reading-fab${open ? " open" : ""}`}
        aria-label="Reading options"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <SlidersIcon />
      </button>
    </div>
  );
}
