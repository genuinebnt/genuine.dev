"use client";

import { useEffect, useState } from "react";
import { readStatusLine } from "../../lib/siteExtras";

export function NavbarStatusCompact() {
  const [line, setLine] = useState("");

  useEffect(() => {
    const sync = () => setLine(readStatusLine());
    sync();
    window.addEventListener("status-line-updated", sync);
    return () => window.removeEventListener("status-line-updated", sync);
  }, []);

  if (!line) return null;
  return (
    <span className="nav-tray-rail-cell nav-tray-status nav-tray-status-compact" title={line}>
      {line.length > 24 ? `${line.slice(0, 22)}…` : line}
    </span>
  );
}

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
    <div className="nav-tray-widget nav-tray-status" title={line}>
      <span className="nav-status-text">{line}</span>
    </div>
  );
}
