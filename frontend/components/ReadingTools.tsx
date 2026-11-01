"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getToken } from "../lib/auth";
import { readReadingPrefs, writeReadingPrefs, type ReadingPrefs } from "../lib/siteExtras";
import { findScrollRoot, scrollToHashTarget } from "../lib/scrollRoot";
import { OPEN_READING_SETTINGS_EVENT } from "../lib/navigation";

const WIDTHS: { id: ReadingPrefs["proseWidth"]; label: string; glyph: string }[] = [
  { id: "narrow", label: "Narrow", glyph: "N" },
  { id: "standard", label: "Standard", glyph: "S" },
  { id: "wide", label: "Wide", glyph: "W" },
];

const FONT_FAMILIES: { id: ReadingPrefs["fontFamily"]; label: string; preview: string }[] = [
  { id: "sans", label: "Sans", preview: "var(--sans)" },
  { id: "serif", label: "Serif", preview: "Georgia, 'Iowan Old Style', serif" },
  // The site's own default mono font — not the code-block-specific Nerd Font
  // icon stack (`--mono-code`'s fallback chain), so this reads as "the site's
  // own look," matching everywhere else `--mono` is used (nav, dates, labels).
  { id: "mono", label: "Site default", preview: "var(--mono)" },
];

const FONT_SCALES: { id: ReadingPrefs["fontScale"]; label: string }[] = [
  { id: "small", label: "S" },
  { id: "default", label: "M" },
  { id: "large", label: "L" },
  { id: "xlarge", label: "XL" },
];

const LINE_SPACINGS: { id: ReadingPrefs["lineSpacing"]; label: string }[] = [
  { id: "compact", label: "Tight" },
  { id: "default", label: "Normal" },
  { id: "relaxed", label: "Relaxed" },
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
function TypeIcon() {
  return (
    <svg className="rd-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7V4h16v3" />
      <path d="M9 20h6" />
      <path d="M12 4v16" />
    </svg>
  );
}
function LinkIcon() {
  return (
    <svg className="rd-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.5 1.5" />
      <path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.5-1.5" />
    </svg>
  );
}
function PrinterIcon() {
  return (
    <svg className="rd-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 9V3h12v6" />
      <rect x="4" y="9" width="16" height="8" rx="1" />
      <path d="M6 14h12v7H6z" />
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
function ListIcon() {
  return (
    <svg className="rd-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </svg>
  );
}

type TocItem = { id: string; text: string; sub: boolean };

/** Read the article's headings straight from the rendered DOM (comrak puts the id on
 *  an inner anchor, so prefer that over the heading's own id). */
function readToc(): TocItem[] {
  const root = document.getElementById("reading-target");
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>(".prose h2, .prose h3"))
    .map((h) => {
      const id = h.querySelector("a[id]")?.id ?? h.id;
      const text = h.textContent?.replace(/#$/, "").trim() ?? "";
      return { id, text, sub: h.tagName === "H3" };
    })
    .filter((item) => item.id && item.text);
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
  const [tocOpen, setTocOpen] = useState(false);
  const [toc, setToc] = useState<TocItem[]>([]);
  const [typographyOpen, setTypographyOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  function copyLink() {
    void navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1600);
  }

  // The side rail is hidden below the panel breakpoint, so this sheet is the only
  // way to reach the outline on a phone. Read headings when it's opened, after
  // DocInteractive has already added the anchors.
  function openToc() {
    setToc(readToc());
    setTocOpen(true);
    setOpen(false);
  }

  function jumpTo(id: string) {
    setTocOpen(false);
    const target = document.getElementById(id);
    if (!target) return;
    const root = findScrollRoot(target);
    scrollToHashTarget(root, target);
  }

  useEffect(() => {
    if (!tocOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setTocOpen(false);
    document.body.classList.add("nav-sheet-open");
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("nav-sheet-open");
      window.removeEventListener("keydown", onKey);
    };
  }, [tocOpen]);

  useEffect(() => {
    setAuthed(!!getToken());
    setPrefs(readReadingPrefs());
    const sync = () => setPrefs(readReadingPrefs());
    window.addEventListener("reading-prefs-updated", sync);
    // The header's "Aa" control opens the typography panel of this pill.
    const openTypography = () => {
      setOpen(true);
      setTypographyOpen(true);
    };
    window.addEventListener(OPEN_READING_SETTINGS_EVENT, openTypography);
    return () => {
      window.removeEventListener("reading-prefs-updated", sync);
      window.removeEventListener(OPEN_READING_SETTINGS_EVENT, openTypography);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setTypographyOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (typographyOpen) setTypographyOpen(false);
      else setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, typographyOpen]);

  if (!prefs) return null;

  return (
    <>
      <div
        className={`toc-scrim${tocOpen ? " is-open" : ""}`}
        onClick={() => setTocOpen(false)}
        aria-hidden
      />
      <div
        className={`toc-sheet${tocOpen ? " is-open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Table of contents"
      >
        <div className="toc-sheet-head">
          <span>On this page</span>
          <button type="button" className="toc-sheet-close" onClick={() => setTocOpen(false)} aria-label="Close">
            ✕
          </button>
        </div>
        <nav className="toc-sheet-list">
          {toc.length === 0 ? (
            <p className="toc-sheet-empty">No sections in this article.</p>
          ) : (
            toc.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`toc-sheet-link${item.sub ? " sub" : ""}`}
                onClick={() => jumpTo(item.id)}
              >
                {item.text}
              </button>
            ))
          )}
        </nav>
      </div>

      <div className={`reading-dial-wrap${open ? " is-open" : ""}`} ref={wrapRef}>
      <div className="reading-dial" role="menu" aria-hidden={!open}>
        <button
          type="button"
          className="rd-btn rd-toc"
          role="menuitem"
          title="Contents"
          tabIndex={open ? 0 : -1}
          onClick={openToc}
        >
          <ListIcon />
        </button>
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
        <span className="rd-sep" aria-hidden />
        <button
          type="button"
          className={`rd-btn${copiedLink ? " active" : ""}`}
          role="menuitem"
          title={copiedLink ? "Copied!" : "Copy link"}
          tabIndex={open ? 0 : -1}
          onClick={copyLink}
        >
          <LinkIcon />
        </button>
        <button
          type="button"
          className="rd-btn"
          role="menuitem"
          title="Print"
          tabIndex={open ? 0 : -1}
          onClick={() => window.print()}
        >
          <PrinterIcon />
        </button>
        <span className="rd-sep" aria-hidden />
        <button
          type="button"
          className={`rd-btn${typographyOpen ? " active" : ""}`}
          aria-expanded={typographyOpen}
          aria-haspopup="true"
          title="Reading settings"
          tabIndex={open ? 0 : -1}
          onClick={() => setTypographyOpen((v) => !v)}
        >
          <TypeIcon />
        </button>
      </div>

      {typographyOpen && (
        <div className="rd-typography-panel" role="menu" aria-label="Reading settings">
          <div className="rd-typ-row rd-typ-row--width">
            <span className="rd-typ-label">Width</span>
            <div className="rd-typ-opts">
              {WIDTHS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  className={`rd-typ-opt${prefs.proseWidth === w.id ? " active" : ""}`}
                  role="menuitemradio"
                  aria-checked={prefs.proseWidth === w.id}
                  title={`${w.label} width — has no visible effect below ~720px wide, since narrow and wide both collapse to full width there`}
                  onClick={() => writeReadingPrefs({ proseWidth: w.id })}
                >
                  {w.glyph}
                </button>
              ))}
            </div>
          </div>

          <div className="rd-typ-row">
            <span className="rd-typ-label">Font</span>
            <div className="rd-typ-opts">
              {FONT_FAMILIES.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`rd-typ-opt${prefs.fontFamily === f.id ? " active" : ""}`}
                  role="menuitemradio"
                  aria-checked={prefs.fontFamily === f.id}
                  title={f.label}
                  style={{ fontFamily: f.preview }}
                  onClick={() => writeReadingPrefs({ fontFamily: f.id })}
                >
                  Aa
                </button>
              ))}
            </div>
          </div>

          <div className="rd-typ-row">
            <span className="rd-typ-label">Size</span>
            <div className="rd-typ-opts">
              {FONT_SCALES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`rd-typ-opt${prefs.fontScale === s.id ? " active" : ""}`}
                  role="menuitemradio"
                  aria-checked={prefs.fontScale === s.id}
                  title={`${s.label} text`}
                  onClick={() => writeReadingPrefs({ fontScale: s.id })}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rd-typ-row">
            <span className="rd-typ-label">Spacing</span>
            <div className="rd-typ-opts">
              {LINE_SPACINGS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`rd-typ-opt rd-typ-opt--wide${prefs.lineSpacing === s.id ? " active" : ""}`}
                  role="menuitemradio"
                  aria-checked={prefs.lineSpacing === s.id}
                  title={`${s.label} line spacing`}
                  onClick={() => writeReadingPrefs({ lineSpacing: s.id })}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className={`rd-typ-focus${prefs.focusMode ? " active" : ""}`}
            role="menuitemcheckbox"
            aria-checked={prefs.focusMode}
            onClick={() => writeReadingPrefs({ focusMode: !prefs.focusMode })}
          >
            <FocusIcon />
            Focus mode
          </button>
        </div>
      )}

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
    </>
  );
}
