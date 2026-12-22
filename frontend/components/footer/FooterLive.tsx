"use client";

import { useEffect, useState } from "react";
import { API } from "../../lib/api";
import { KeyHint } from "../KeyHint";

/** Live API health for the footer's status line: checked from the reader's browser, with how long the answer took. */
export function SystemStatus() {
  const [health, setHealth] = useState<{ ok: boolean; ms: number } | null>(null);
  useEffect(() => {
    const asked = performance.now();
    const answered = (ok: boolean) => setHealth({ ok, ms: Math.round(performance.now() - asked) });
    fetch(`${API}/healthz`, { cache: "no-store" }).then(
      (res) => answered(res.ok),
      () => answered(false),
    );
  }, []);
  if (health === null) return <span className="ok">Checking…</span>;
  return (
    <span className={`ok${health.ok ? "" : " down"}`}>
      <i className="hd-dot ping" style={{ "--c": health.ok ? "var(--grn)" : "var(--bad)" } as React.CSSProperties} />
      {health.ok ? "All systems normal" : "API unreachable"}
      {health.ok && <span className="ft2-ms">{health.ms} ms</span>}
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
