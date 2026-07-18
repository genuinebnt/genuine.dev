"use client";

import { useNavbarCountdown } from "./NavbarProviders";
import { PauseIcon, PlayIcon, ResetIcon } from "./icons";

export function NavbarCountdownCompact() {
  const { minutes, running, secondsLeft, display, toggleRun, cyclePreset } = useNavbarCountdown();
  // While idle (never started, or reset), `display` falls back to the same
  // "{minutes}m" text as the preset pill next to it — showing both duplicates
  // the duration instead of adding information. Once running or paused with
  // time remaining, `display` switches to a real m:ss countdown and is worth
  // showing.
  const showDisplay = secondsLeft > 0 || running;

  return (
    <div className={`nav-tray-rail-cell nav-tray-countdown${running ? " is-running" : ""}`}>
      <button
        type="button"
        className="meta-pill nav-tray-pill nav-tray-rail-pill"
        onClick={cyclePreset}
        disabled={running}
        title="Cycle preset duration"
      >
        {minutes}m
      </button>
      {showDisplay && <span className="nav-timer-display nav-tray-rail-timer">{display}</span>}
      <button
        type="button"
        className="ft-btn nav-tray-ic-btn"
        onClick={toggleRun}
        title={running ? "Pause countdown" : "Start countdown"}
        aria-label={running ? "Pause countdown" : "Start countdown"}
      >
        {running ? <PauseIcon /> : <PlayIcon />}
      </button>
    </div>
  );
}

export default function NavbarCountdown() {
  const { minutes, running, secondsLeft, display, toggleRun, reset, cyclePreset } = useNavbarCountdown();
  const showDisplay = secondsLeft > 0 || running;

  return (
    <div className={`nav-tray-widget nav-tray-countdown${running ? " is-running" : ""}`}>
      <button
        type="button"
        className="meta-pill nav-tray-pill"
        onClick={cyclePreset}
        disabled={running}
        title="Cycle preset duration"
      >
        {minutes}m
      </button>
      {showDisplay && <span className="nav-timer-display">{display}</span>}
      <button
        type="button"
        className="ft-btn nav-tray-ic-btn"
        onClick={toggleRun}
        title={running ? "Pause" : "Start"}
        aria-label={running ? "Pause countdown" : "Start countdown"}
      >
        {running ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button type="button" className="ft-btn nav-tray-ic-btn" onClick={reset} title="Reset" aria-label="Reset countdown">
        <ResetIcon />
      </button>
    </div>
  );
}
