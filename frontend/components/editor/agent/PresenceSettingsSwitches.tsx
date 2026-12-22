"use client";

import { setPresenceSettings, usePresenceSettings } from "../../../lib/agent/presence/settings";

/** The owner's two choices about watching the assistant, under the conversation (board "Editor · everything together"). */
export function PresenceSettingsSwitches() {
  const { pointer, fast } = usePresenceSettings();
  return (
    <div className="pr-set">
      {/* A touch screen has no pointer to show. */}
      <button type="button" className="k-switch pr-pointer" role="switch" aria-checked={pointer} onClick={() => setPresenceSettings({ pointer: !pointer })}>
        <span className="k-track" aria-hidden="true" />
        Show the assistant&apos;s pointer
      </button>
      <button type="button" className="k-switch" role="switch" aria-checked={fast} onClick={() => setPresenceSettings({ fast: !fast })}>
        <span className="k-track" aria-hidden="true" />
        Fast: no pauses, no pointer
      </button>
    </div>
  );
}
