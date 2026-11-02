"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { dismissToast, getToasts, subscribeToasts, type Toast } from "../../lib/toast";

const NONE: Toast[] = [];
const TONES: Record<Toast["tone"], { colour: string; icon: string }> = {
  ok: { colour: "var(--grn)", icon: "✓" },
  info: { colour: "var(--fnc)", icon: "i" },
  error: { colour: "var(--bad)", icon: "!" },
};

/** The stack for `showToast`, mounted once in the root layout. Uses the board's `.k-toast`. */
export default function ToastHost() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, () => NONE);
  if (toasts.length === 0) return null;
  return (
    <div className="k-toasts" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className="k-toast" style={{ "--c": TONES[toast.tone].colour } as CSSProperties}>
          <span className="ic" aria-hidden="true">{TONES[toast.tone].icon}</span>
          <span>
            {toast.text}
            {toast.detail && <small>{toast.detail}</small>}
          </span>
          {toast.action && (
            <button
              type="button"
              className="act"
              onClick={() => {
                toast.action?.run();
                dismissToast(toast.id);
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button type="button" className="act x" aria-label="Dismiss" onClick={() => dismissToast(toast.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
