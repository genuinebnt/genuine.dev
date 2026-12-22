"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { normaliseHex } from "@/lib/colorField";
import { useFloatingMenu } from "./useFloatingMenu";

/** Replaces the browser colour input: swatch button, popover with a hex field and the suggested swatches. */
export function ColorField({ value, onChange, ariaLabel, swatches = [] }: { value: string; onChange: (hex: string) => void; ariaLabel: string; swatches?: string[] }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const popLeave = useLeaveRef(popRef);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };
  const { placement } = useFloatingMenu({ open, triggerRef, menuRef: popRef, onClose: close, minWidth: 200 });

  const commit = (text: string) => {
    const hex = normaliseHex(text);
    if (hex) {
      setDraft(hex);
      onChange(hex);
    } else setDraft(value);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="k-swatch"
        style={{ "--c": value } as React.CSSProperties}
        onClick={() => {
          setDraft(value);
          setOpen((was) => !was);
        }}
      >
        <i aria-hidden="true" />
        <span className="mono">{value}</span>
      </button>
      {open &&
        createPortal(
          <div
            ref={popLeave}
            role="dialog"
            aria-label={ariaLabel}
            className="k-menu k-colour"
            style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, width: placement?.width, maxHeight: placement?.maxHeight, visibility: placement ? "visible" : "hidden" }}
          >
            {swatches.length > 0 && (
              <div className="k-colour-grid">
                {swatches.map((hex) => (
                  <button key={hex} type="button" aria-label={hex} aria-pressed={hex === value} style={{ "--c": hex } as React.CSSProperties} onClick={() => commit(hex)} />
                ))}
              </div>
            )}
            <input {...fieldProps("code")}
              className="k-inp mono"
              aria-label="Hex colour"
              autoFocus
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={(event) => commit(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                commit(event.currentTarget.value);
                close(true);
              }}
            />
          </div>,
          document.body,
        )}
    </>
  );
}
