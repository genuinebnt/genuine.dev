"use client";

import { useEffect, useState } from "react";
import { API } from "../../lib/api";
import { KeyHint } from "../KeyHint";

/** Live API health for the footer's status line, checked from the reader's browser. */
export function SystemStatus() {
  const [healthy, setHealthy] = useState<boolean | null>(null);
  useEffect(() => {
    fetch(`${API}/healthz`, { cache: "no-store" }).then(
      (res) => setHealthy(res.ok),
      () => setHealthy(false),
    );
  }, []);
  if (healthy === null) return <span className="ok">Checking…</span>;
  return (
    <span className={`ok${healthy ? "" : " down"}`}>
      <i className="hd-dot ping" style={{ "--c": healthy ? "var(--grn)" : "var(--bad)" } as React.CSSProperties} />
      {healthy ? "All systems normal" : "API unreachable"}
    </span>
  );
}

/** Footer links that open overlays rather than pages. */
export function OverlayLink({ event, label, shortcut }: { event: "open-cmdk" | "open-kbd-help"; label: string; shortcut: string }) {
  return (
    <button type="button" className="ft2-link" onClick={() => window.dispatchEvent(new CustomEvent(event))}>
      {label} <KeyHint>{shortcut}</KeyHint>
    </button>
  );
}
