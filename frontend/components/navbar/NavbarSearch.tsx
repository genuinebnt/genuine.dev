"use client";

import { openSiteSearch } from "../../lib/navbar";

/** Opens the command palette — ⌘K shortcut still works; UI is icon-only. */
export default function NavbarSearch() {
  return (
    <div className="nav-tray-rail-cell nav-tray-search-cell">
      <button
        type="button"
        className="nav-tray-search"
        onClick={openSiteSearch}
        aria-label="Search site"
      >
        <svg
          className="nav-tray-search-ic"
          viewBox="0 0 24 24"
          aria-hidden
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      </button>
    </div>
  );
}
