"use client";

import { useRef, type ReactNode, type Ref } from "react";

/**
 * The dimmed page behind a dialog; a press on it closes the dialog. A click, because a phone sends nothing else for a tap on
 * plain page, but only one that also began on the scrim: selecting text in the dialog and letting go beside it is not a press.
 */
export function Scrim({ className = "ed-scrim", onClose, children, ref }: { className?: string; onClose: () => void; children?: ReactNode; ref?: Ref<HTMLDivElement> }) {
  const beganHere = useRef(false);
  return (
    <div
      ref={ref}
      className={className}
      role="presentation"
      onPointerDown={(event) => {
        beganHere.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (beganHere.current && event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </div>
  );
}
