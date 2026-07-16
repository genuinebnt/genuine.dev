"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

export type MobileNavLink = { href: string; label: string; active: boolean; admin?: boolean; tint?: string };

/**
 * Mobile/tablet navigation: a burger that opens a slide-down sheet.
 *
 * Below the nav breakpoint the desktop pill row and widget tray are hidden (they
 * wrapped onto a second line and overflowed), and everything lives here instead.
 */
export default function MobileNav({ links }: { links: MobileNavLink[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // The portal target (document.body) doesn't exist during SSR, and the sheet's
  // DOM nodes are always present (visibility is CSS-driven by `open`, not
  // conditional rendering) — portaling as soon as `document` exists would make
  // the client's first hydration pass diverge from the server-rendered HTML.
  // Mounting only after an effect keeps that first pass identical on both sides.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Close on route change so tapping a link dismisses the sheet.
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.body.classList.add("nav-sheet-open");
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("nav-sheet-open");
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const sheet = (
    <>
      <div className={`nav-scrim${open ? " is-open" : ""}`} onClick={() => setOpen(false)} aria-hidden />

      <div className={`nav-sheet${open ? " is-open" : ""}`} role="dialog" aria-modal="true" aria-label="Site menu">
        <nav className="nav-sheet-links">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`nav-sheet-link${link.active ? " active" : ""}${link.admin ? " admin" : ""}`}
              style={link.tint ? ({ "--seg": link.tint } as CSSProperties) : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <button
          type="button"
          className="nav-sheet-search"
          onClick={() => {
            setOpen(false);
            window.dispatchEvent(new CustomEvent("open-cmdk"));
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.2-3.2" />
          </svg>
          Search the site
          <span className="kbd">⌘K</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="mobile-nav">
      <button
        type="button"
        className={`nav-burger${open ? " is-open" : ""}`}
        aria-expanded={open}
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden />
        <span aria-hidden />
      </button>

      {/* Portaled to <body>: .nav already has its own backdrop-filter, and a
          backdrop-filter nested inside another one renders with no visible
          blur on WebKit/Safari — this keeps the sheet's blur sampling real
          page content instead of .nav's already-filtered layer. */}
      {mounted ? createPortal(sheet, document.body) : null}
    </div>
  );
}
