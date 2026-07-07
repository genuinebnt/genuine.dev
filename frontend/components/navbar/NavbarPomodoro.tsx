"use client";

import { formatTimer } from "../../lib/navbar";
import { useNavbarPomodoro } from "./NavbarProviders";
import { PauseIcon, PlayIcon, ResetIcon } from "./icons";

export function NavbarPomodoroCompact() {
  const { phase, secondsLeft, running, toggleRun } = useNavbarPomodoro();

  return (
    <div className={`nav-tray-rail-cell nav-tray-pomodoro phase-${phase}${running ? " is-running" : ""}`}>
      <span className="nav-timer-display nav-tray-rail-timer">{formatTimer(secondsLeft)}</span>
      <button
        type="button"
        className="ft-btn nav-tray-ic-btn"
        onClick={toggleRun}
        title={running ? "Pause pomodoro" : "Start pomodoro"}
        aria-label={running ? "Pause pomodoro" : "Start pomodoro"}
      >
        {running ? <PauseIcon /> : <PlayIcon />}
      </button>
    </div>
  );
}

export default function NavbarPomodoro() {
  const { phase, secondsLeft, running, toggleRun, reset } = useNavbarPomodoro();

  return (
    <div className={`nav-tray-widget nav-tray-pomodoro phase-${phase}${running ? " is-running" : ""}`}>
      <span className="nav-timer-display" title={phase === "work" ? "Focus" : "Break"}>
        {formatTimer(secondsLeft)}
      </span>
      <button
        type="button"
        className="ft-btn nav-tray-ic-btn"
        onClick={toggleRun}
        title={running ? "Pause" : "Start"}
        aria-label={running ? "Pause pomodoro" : "Start pomodoro"}
      >
        {running ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button type="button" className="ft-btn nav-tray-ic-btn" onClick={reset} title="Reset" aria-label="Reset pomodoro">
        <ResetIcon />
      </button>
    </div>
  );
}
