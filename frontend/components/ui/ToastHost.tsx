"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { useState, useSyncExternalStore, type CSSProperties } from "react";
import { TOAST_WITH_ACTION_MS, dismissToast, getToasts, holdToast, releaseToast, subscribeToasts, type Toast } from "../../lib/toast";
import CloseIcon from "./CloseIcon";
import LineIcon from "./LineIcon";
import type { MenuIconName } from "./menuIcons";
import { KeyWords } from "../KeyHint";

const NONE: Toast[] = [];
const TONES: Record<Toast["tone"], { colour: string; icon: MenuIconName }> = {
  ok: { colour: "var(--grn)", icon: "check" },
  info: { colour: "var(--fnc)", icon: "info" },
  error: { colour: "var(--bad)", icon: "alert" },
};

/** The stack for `showToast`, mounted once in the root layout. Uses the board's `.k-toast`. */
export default function ToastHost() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, () => NONE);
  // The list stays when empty: screen readers only announce into a region that was already there.
  return (
    <div className="k-toasts" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  );
}

function ToastItem({ toast }: { toast: Toast }) {
  const [held, setHeld] = useState(false);
  const hold = () => {
    holdToast(toast.id);
    setHeld(true);
  };
  const release = () => {
    releaseToast(toast.id);
    setHeld(false);
  };
  return (
    <div
      ref={leaveMotion}
      className="k-toast"
      style={{ "--c": TONES[toast.tone].colour } as CSSProperties}
      data-held={held || undefined}
      onPointerEnter={hold}
      onPointerLeave={release}
      onFocus={hold}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && release()}
    >
      <span className="ic" aria-hidden="true">
        <LineIcon name={TONES[toast.tone].icon} size={15} />
      </span>
      <span>
        {toast.text}
        {toast.detail && (
          <small>
            <KeyWords>{toast.detail}</KeyWords>
          </small>
        )}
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
        <CloseIcon size={14} />
      </button>
      {toast.action && !toast.sticky && <i className="ttl" aria-hidden="true" style={{ "--ttl": `${TOAST_WITH_ACTION_MS}ms` } as CSSProperties} />}
    </div>
  );
}
