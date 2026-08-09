"use client";

import { useEffect, useState } from "react";
import { readStatusLine } from "../../lib/siteExtras";

/** Longer than this and the status line starts pushing the section links around. */
const MAX_CHARS = 28;

export default function NavbarStatus() {
  const [line, setLine] = useState("");

  useEffect(() => {
    const sync = () => setLine(readStatusLine());
    sync();
    window.addEventListener("status-line-updated", sync);
    return () => window.removeEventListener("status-line-updated", sync);
  }, []);

  // Configured from the admin Settings panel; render nothing until set (no inline prompt).
  if (!line) return null;

  return (
    <span className="nav-status" title={line}>
      {line.length > MAX_CHARS ? `${line.slice(0, MAX_CHARS - 1)}…` : line}
    </span>
  );
}
