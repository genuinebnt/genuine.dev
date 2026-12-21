"use client";

import { useRef, type KeyboardEvent, type MouseEvent } from "react";
import { COVER_CROPS, CENTER_FOCUS, focusFromTap, nudgeFocus, objectPosition, type CoverFocus } from "../../lib/cover/focus";

const KEY_STEP = 5;
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};

/**
 * The cover with its focal point (M357): tap the image to set the point that matters, and each
 * crop the site draws from it (card, tile, tall phone card, share image) previews beside it.
 * Arrow keys move the point for keyboard users.
 */
export function CoverFocusPicker({ src, alt, focus, onChange }: { src: string; alt: string; focus: CoverFocus | null; onChange: (next: CoverFocus | null) => void }) {
  const surface = useRef<HTMLButtonElement>(null);
  const point = focus ?? CENTER_FOCUS;
  const position = objectPosition(focus);

  const setFromTap = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    onChange(focusFromTap(rect, event.clientX, event.clientY));
  };

  const nudge = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    onChange(nudgeFocus(point, step[0], step[1]));
  };

  return (
    <div className="ed-focus" data-tile="editor-cover-focus">
      <button
        ref={surface}
        type="button"
        className="ed-focus-main"
        aria-label={focus ? `Cover focal point at ${point.x}% across, ${point.y}% down. Click or use the arrow keys to move it.` : "Set the cover focal point. Click the image, or use the arrow keys."}
        onClick={setFromTap}
        onKeyDown={nudge}
      >
        {/* An uploaded URL of unknown size: next/image can't lay it out. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} />
        <i className="ed-focus-dot" style={{ insetInlineStart: `${point.x}%`, insetBlockStart: `${point.y}%` }} aria-hidden="true" />
        <span className="ed-focus-hint">tap to set the point</span>
      </button>
      <div className="ed-focus-crops">
        <div className="ed-focus-crop" data-crop="card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" style={{ objectPosition: position }} />
          <span>{COVER_CROPS[0].label}</span>
        </div>
        <div className="ed-focus-row">
          {COVER_CROPS.slice(1).map((crop) => (
            <div key={crop.id} className="ed-focus-crop" data-crop={crop.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" style={{ objectPosition: position }} />
            </div>
          ))}
        </div>
        <span className="ed-focus-cap">{COVER_CROPS.slice(1).map((crop) => crop.label).join(" · ")}</span>
      </div>
    </div>
  );
}
