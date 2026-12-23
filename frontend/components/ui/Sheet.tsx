"use client";

import { memo, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLayer } from "../../hooks/useLayer";
import { DURATION_MS, EASING } from "../../lib/motionTokens";
import { motionIsReduced } from "../../lib/motion";
import { releaseVelocity, withSample, type DragSample } from "../../lib/flick";
import { shouldClose } from "../../lib/sheetPull";
import { useVisualViewport } from "../../lib/useVisualViewport";
import { FestivalLayer } from "../FestivalLayer";
import IconButton from "./IconButton";
import { useFocusTrap } from "./useFocusTrap";

/** A press on one of these is a press on the control, never the start of a pull. */
const CONTROLS = "a, button, input, textarea, select, [role=button]";

/** What the sheet shows, held still while it slides away: its owner has usually cleared the state it was drawn from. */
const Held = memo(
  function Held({ children }: { live: boolean; children: ReactNode }) {
    return <>{children}</>;
  },
  (_, next) => !next.live,
);

/**
 * The one bottom sheet (contents, reading tools, filters, the graph's page, search, answers, the assistant). It slides over the page
 * from the bottom edge, and from the right edge on a phone held sideways. It owns what every sheet needs: the scrim, the page held
 * still behind it, a grip and header that pull down to close, Back and Escape, and focus that goes in and returns to the opener.
 *
 * Mount it always and switch `open`: it leaves by the way it came, so it must outlive its closing. `className` goes on the layer
 * around the sheet and may set `--sheet-max` (share of the visible height it may take), `--sheet-size` (a fixed height instead of
 * one that follows the content) and `--sheet-z`.
 */
export default function Sheet({
  open,
  onClose,
  title,
  aside,
  head,
  onBack,
  view = "",
  modal = true,
  className,
  tile,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** The dialog's name; drawn as its heading unless `head` takes that row. */
  title: string;
  /** Beside the title, before the close button: a count, a small action. */
  aside?: ReactNode;
  /** Replaces the title row, close button included. */
  head?: ReactNode;
  /** Shows a back button before the title, for a sheet opened from another view of itself. */
  onBack?: () => void;
  /** Names the content shown. When it changes, the sheet glides to the new height and the content fades in. */
  view?: string;
  /** False leaves the page behind in use: no scrim, no held page, and focus may leave. */
  modal?: boolean;
  className?: string;
  /** The parity tile this sheet stands for. */
  tile?: string;
  children: ReactNode;
}) {
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);
  const titleId = useId();
  const layer = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const pull = useRef<{ pointer: number; from: number; samples: DragSample[] } | null>(null);

  useLayer(open, onClose);
  useFocusTrap(sheet, open && modal);
  useVisualViewport(open, layer);

  // Unmounts once the slide out has really ended, whatever its length: nothing to wait for (Reduce motion, a hidden tab) ends at once.
  useEffect(() => {
    if (open || !present) return;
    let current = true;
    const leaving = sheet.current?.getAnimations() ?? [];
    void Promise.allSettled(leaving.map((animation) => animation.finished)).then(() => current && setPresent(false));
    return () => {
      current = false;
    };
  }, [open, present]);

  // A layout effect, so the opener is read before anything inside the sheet takes the focus in its own effect.
  useLayoutEffect(() => {
    const element = sheet.current;
    if (!open || !element) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      // A reader who has already moved on (a sheet that leaves the page in use) keeps their place.
      const focused = document.activeElement;
      if (focused === document.body || element.contains(focused)) opener?.focus({ preventScroll: true });
    };
  }, [open]);
  // Also after a change of view, which takes away the control that was pressed. Content that places the focus itself has done so by now.
  useEffect(() => {
    if (open && !sheet.current?.contains(document.activeElement)) sheet.current?.focus({ preventScroll: true });
  }, [open, view]);

  // The last height painted: the observer reports after layout, so a change of `view` still finds the old one below.
  const height = useRef(0);
  useEffect(() => {
    const element = sheet.current;
    if (!present || !element) return;
    const observer = new ResizeObserver(() => {
      height.current = element.offsetHeight;
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      height.current = 0;
    };
  }, [present]);
  // New content of another height: the sheet starts with its top edge where it was and glides to where it is now.
  useLayoutEffect(() => {
    const element = sheet.current;
    const moved = element && height.current > 0 ? element.offsetHeight - height.current : 0;
    if (!element || moved === 0 || motionIsReduced()) return;
    element.animate([{ transform: `translateY(${moved}px)` }, { transform: "none" }], { duration: DURATION_MS.slow, easing: EASING.standard });
  }, [view]);

  if (!present) return null;

  function startPull(event: PointerEvent<HTMLElement>) {
    const element = sheet.current;
    if (event.button !== 0 || !element || (event.target as Element).closest(CONTROLS)) return;
    // On its side the sheet stands on the right edge and draws no grip: there is nowhere down to pull it to.
    if (event.currentTarget.querySelector<HTMLElement>(".k-sheet-grip")?.offsetParent === null) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    // Caught in mid-slide, it carries on from where it is instead of jumping to its place.
    const offset = new DOMMatrixReadOnly(getComputedStyle(element).transform).m42;
    pull.current = { pointer: event.pointerId, from: event.clientY - offset, samples: [{ px: event.clientY, at: event.timeStamp }] };
    element.dataset.pulling = "";
    follow(offset);
  }

  function follow(distance: number) {
    const element = sheet.current;
    if (!element) return;
    element.style.transform = `translateY(${distance}px)`;
    if (scrim.current) scrim.current.style.opacity = String(1 - distance / element.offsetHeight);
  }

  function movePull(event: PointerEvent<HTMLElement>) {
    const press = pull.current;
    if (!press || press.pointer !== event.pointerId) return;
    press.samples = withSample(press.samples, { px: event.clientY, at: event.timeStamp });
    follow(Math.max(0, event.clientY - press.from));
  }

  function endPull(event: PointerEvent<HTMLElement>) {
    const press = pull.current;
    const element = sheet.current;
    if (!press || press.pointer !== event.pointerId || !element) return;
    pull.current = null;
    // Back under the stylesheet, whose transition takes it from under the finger to its place, or out if it closes.
    delete element.dataset.pulling;
    element.style.removeProperty("transform");
    scrim.current?.style.removeProperty("opacity");
    if (event.type === "pointerup" && shouldClose(event.clientY - press.from, releaseVelocity(press.samples, event.timeStamp))) onClose();
  }

  function onKeyDown(event: KeyboardEvent) {
    // A field or menu inside that used the key itself (a suggestion list) keeps the sheet open.
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    onClose();
  }

  return createPortal(
    <div ref={layer} className={className ? `k-sheet-layer ${className}` : "k-sheet-layer"} data-open={open ? "" : undefined} data-modal={modal ? "" : undefined} inert={!open}>
      {modal && <div ref={scrim} className="k-sheet-scrim" onClick={onClose} aria-hidden="true" />}
      <div ref={sheet} className="k-sheet" role="dialog" aria-modal={modal || undefined} aria-labelledby={head ? undefined : titleId} aria-label={head ? title : undefined} tabIndex={-1} data-tile={tile} onKeyDown={onKeyDown}>
        <Held live={open}>
          <div className="k-sheet-pull" onPointerDown={startPull} onPointerMove={movePull} onPointerUp={endPull} onPointerCancel={endPull}>
            <span className="k-sheet-grip" aria-hidden="true" />
            {head ?? (
              <div className="k-sheet-h">
                {onBack && (
                  <IconButton label="Back" size="md" onClick={onBack}>
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M10 3.5 5.5 8l4.5 4.5" />
                    </svg>
                  </IconButton>
                )}
                <h2 id={titleId}>{title}</h2>
                {aside}
                <IconButton label="Close" size="md" onClick={onClose}>
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </IconButton>
              </div>
            )}
          </div>
          <div key={view} className="k-sheet-b">
            {children}
          </div>
        </Held>
        <FestivalLayer />
      </div>
    </div>,
    document.body,
  );
}
