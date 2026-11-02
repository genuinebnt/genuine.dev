"use client";

import { formatTimer } from "./NavbarProviders";
import { useNavbarPomodoro } from "./NavbarProviders";
import { PauseIcon, PlayIcon, ResetIcon } from "./icons";

export default function NavbarPomodoro() {
  const { phase, secondsLeft, running, toggleRun, reset } = useNavbarPomodoro();

  return (
    <div className={`nav-timer phase-${phase}${running ? " is-running" : ""}`}>
      <span className="nav-timer-display" data-tip={phase === "work" ? "Focus" : "Break"}>
        {formatTimer(secondsLeft)}
      </span>
      <button
        type="button"
        className="nav-mini-btn"
        onClick={toggleRun}
        data-tip={running ? "Pause" : "Start"}
        aria-label={running ? "Pause pomodoro" : "Start pomodoro"}
      >
        {running ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button
        type="button"
        className="nav-mini-btn"
        onClick={reset}
        data-tip="Reset"
        aria-label="Reset pomodoro"
      >
        <ResetIcon />
      </button>
    </div>
  );
}
