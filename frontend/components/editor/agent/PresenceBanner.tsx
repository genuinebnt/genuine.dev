"use client";

import { forwardRef } from "react";
import { KeyHint } from "../../KeyHint";
import type { Banner, Press } from "../../../lib/agent/presence/words";

/** The one banner of the assistant's presence: what it is doing and how to stop it (board "One banner, eight states"). */
export const PresenceBanner = forwardRef<HTMLDivElement, { banner: Banner; onPress: (press: Press) => void }>(function PresenceBanner({ banner, onPress }, ref) {
  return (
    <div ref={ref} className="pr-ban" role="group" aria-label="Assistant" data-tile="editor-presence">
      <span className={`pr-dot ${banner.dot}`} aria-hidden="true" />
      <span className="tx">
        <b>{banner.head}</b> · {banner.detail}
      </span>
      {banner.buttons.length > 0 && <span className="sp" aria-hidden="true" />}
      {banner.buttons.map((button) => (
        <button key={button.press} type="button" className={`bt${button.bad ? " bad" : ""}`} onClick={() => onPress(button.press)}>
          {button.label}
          {button.press === "pause" && <KeyHint> Esc</KeyHint>}
        </button>
      ))}
    </div>
  );
});
