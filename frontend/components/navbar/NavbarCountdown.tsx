"use client";

import { useNavbarCountdown } from "./NavbarProviders";
import { PauseIcon, PlayIcon, ResetIcon } from "./icons";

export function NavbarCountdownCompact() {
  const { minutes, running, display, toggleRun, cyclePreset } = useNavbarCountdown();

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
      <span className="nav-timer-display nav-tray-rail-timer">{display}</span>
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
  const { minutes, running, display, toggleRun, reset, cyclePreset } = useNavbarCountdown();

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
      <span className="nav-timer-display">{display}</span>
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
