"use client";

import { useNavbarCountdown } from "./NavbarProviders";
import { PauseIcon, PlayIcon, ResetIcon } from "./icons";

export default function NavbarCountdown() {
  const { minutes, running, secondsLeft, display, toggleRun, reset, cyclePreset } =
    useNavbarCountdown();
  // While idle (never started, or reset), `display` falls back to the same "{minutes}m"
  // text as the preset button next to it — showing both duplicates the duration instead
  // of adding information. Once running or paused with time remaining, `display` switches
  // to a real m:ss countdown and is worth showing.
  const showDisplay = secondsLeft > 0 || running;

  return (
    <div className={`nav-timer${running ? " is-running" : ""}`}>
      <button
        type="button"
        className="nav-timer-preset"
        onClick={cyclePreset}
        disabled={running}
        data-tip="Cycle preset duration"
      >
        {minutes}m
      </button>
      {showDisplay && <span className="nav-timer-display">{display}</span>}
      <button
        type="button"
        className="nav-mini-btn"
        onClick={toggleRun}
        data-tip={running ? "Pause" : "Start"}
        aria-label={running ? "Pause countdown" : "Start countdown"}
      >
        {running ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button
        type="button"
        className="nav-mini-btn"
        onClick={reset}
        data-tip="Reset"
        aria-label="Reset countdown"
      >
        <ResetIcon />
      </button>
    </div>
  );
}
