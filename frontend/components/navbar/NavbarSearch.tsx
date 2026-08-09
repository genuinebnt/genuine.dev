"use client";

import { openSiteSearch } from "../../lib/navbar";
import { SearchIcon } from "./icons";

/**
 * Opens the command palette. Labelled rather than icon-only: it's the most-used
 * control in the bar, and the ⌘K hint is the only place the shortcut is taught.
 */
export default function NavbarSearch() {
  return (
    <button type="button" className="nav-search-btn" onClick={openSiteSearch} aria-label="Search site">
      <SearchIcon />
      <span className="nav-search-label">Search</span>
      <span className="nav-search-kbd" aria-hidden>
        ⌘K
      </span>
    </button>
  );
}
