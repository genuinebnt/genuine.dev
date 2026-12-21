"use client";

import { useState } from "react";

/** The pull to refresh gesture's button (M344): a mouse and the keyboard have no pull, so each live list says "Refresh" in words. Hidden where the pull works. */
export default function RefreshButton({ onRefresh, className = "k-btn xs" }: { onRefresh: () => Promise<unknown>; className?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={`${className} k-refresh`}
      aria-busy={busy}
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void onRefresh().finally(() => setBusy(false));
      }}
    >
      {busy ? "Refreshing…" : "Refresh"}
    </button>
  );
}
