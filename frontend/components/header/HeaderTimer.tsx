"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  LENGTH_LIMITS,
  freshTimer,
  mmss,
  readyChime,
  resetTimer,
  setTimerConfig,
  skipPhase,
  toggleTimer,
  useFocusTimer,
  type TimerConfig,
  type TimerMode,
} from "../../lib/focusTimer";
import { createTitleKeeper, timerTitlePrefix } from "../../lib/tabTitle";
import { Checkbox } from "../ui/Checkbox";

const MODES: [TimerMode, string][] = [
  ["pom", "POMODORO"],
  ["timer", "TIMER"],
  ["sw", "STOPWATCH"],
];

const LENGTHS: { key: keyof typeof LENGTH_LIMITS; label: string; modes: TimerMode[] }[] = [
  { key: "focus", label: "Focus", modes: ["pom"] },
  { key: "breakLength", label: "Break", modes: ["pom"] },
  { key: "countdown", label: "Countdown", modes: ["timer"] },
];

const Play = () => (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d="M5 3.5v9l7-4.5z" />
  </svg>
);
const Pause = () => (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d="M5 3.5h2v9H5zM9 3.5h2v9H9z" />
  </svg>
);
const Reset = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 8a5 5 0 1 0 1.5-3.5M3 2.5V5h2.5" />
  </svg>
);

/** How far round the ring is, as a percentage. A stopwatch has no end, so it turns once a minute. */
function ringPercent(secs: number, total: number, stopwatch: boolean): number {
  if (stopwatch) return ((secs % 60) / 60) * 100;
  return total ? ((total - secs) / total) * 100 : 0;
}

/** Shows the running time in the browser tab, keeping the page's own title (including after route changes) behind it. */
function useTimerInTabTitle() {
  const { config, state } = useFocusTimer();
  const keeperRef = useRef<ReturnType<typeof createTitleKeeper> | null>(null);
  const prefix = timerTitlePrefix(config, state);

  useEffect(() => {
    const keeper = createTitleKeeper(() => document.title, (title) => (document.title = title));
    keeperRef.current = keeper;
    const observer = new MutationObserver(() => keeper.pageTitleMayHaveChanged());
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      keeper.setPrefix(null);
      keeperRef.current = null;
    };
  }, []);

  useEffect(() => {
    keeperRef.current?.setPrefix(prefix);
  }, [prefix]);
}

/** The focus timer in the header (anneal's `MiniTimer`): start/pause on the ring, reset, and the full card from the time. */
export function HeaderTimer() {
  const { config, state } = useFocusTimer();
  useTimerInTabTitle();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    const onPointer = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [open]);

  const stopwatch = config.mode === "sw";
  const onBreak = config.mode === "pom" && state.phase !== "focus";
  const label = stopwatch ? "Stopwatch" : config.mode === "timer" ? "Countdown" : onBreak ? "Break" : "Focus";
  const live = state.running || state.secs !== freshTimer(config).secs;
  const percent = ringPercent(state.secs, state.total, stopwatch);

  return (
    <span className="hd-timer-wrap" ref={wrapRef}>
      <span className={`hd-timer${state.running ? " hd-trun" : ""}${onBreak ? " hd-tbrk" : ""}${live ? " hd-tlive" : ""}`}>
        <button
          type="button"
          className="hd-tring"
          onClick={toggleTimer}
          aria-label={`${state.running ? "Pause" : "Start"} the focus timer`}
          data-tip={`${label}: ${state.running ? "pause" : "start"}`}
        >
          <span className="hd-tarc" style={{ "--p": percent } as CSSProperties} />
          {state.running ? <Pause /> : <Play />}
        </button>
        <button type="button" className="hd-ttime" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="dialog" aria-label={`${label} ${mmss(state.secs)}, timer settings`}>
          {mmss(state.secs)}
        </button>
        <button type="button" className="hd-treset" onClick={resetTimer} aria-label="Stop and reset the focus timer" data-tip="Stop and reset">
          <Reset />
        </button>
      </span>
      {open && <TimerCard />}
    </span>
  );
}

/** The timer's mode, lengths and chime (anneal's `FocusTimer` card), in a popover under the header timer. */
function TimerCard() {
  const { config, state, spent } = useFocusTimer();
  const change = (patch: Partial<TimerConfig>) => setTimerConfig({ ...config, ...patch });
  const stopwatch = config.mode === "sw";
  const fraction = state.total ? state.secs / state.total : 1;
  const tone = stopwatch ? "" : config.mode === "pom" ? (state.phase === "focus" ? "" : " ft-brk") : fraction < 0.05 ? " ft-crit" : fraction < 0.2 ? " ft-warn" : "";
  const label = stopwatch ? "ELAPSED" : config.mode === "timer" ? "REMAINING" : state.phase === "focus" ? `FOCUS ${state.cycle} / 4` : state.phase === "long" ? "LONG BREAK" : "BREAK";
  const untouched = stopwatch ? state.secs === 0 : state.secs === state.total;
  const finished = config.mode === "timer" && !state.running && state.secs === 0;
  const worked = Math.floor(spent / 60);

  return (
    <div className={`hd-ft${tone}`} role="dialog" aria-label="Focus timer">
      <h6 className="ft-h">
        <span>FOCUS</span>
        <span className="ft-modes" role="group" aria-label="Timer mode">
          {MODES.map(([mode, text]) => (
            <button key={mode} type="button" aria-pressed={config.mode === mode} className={config.mode === mode ? "ft-on" : ""} onClick={() => change({ mode })}>
              {text}
            </button>
          ))}
        </span>
      </h6>
      <div className="ft-body">
        <div className={`ft-ring${state.running ? " ft-run" : ""}`} style={{ "--p": ringPercent(state.secs, state.total, stopwatch) } as CSSProperties}>
          <span>
            <b>{mmss(state.secs)}</b>
            <small>{label}</small>
          </span>
        </div>
        <div className="ft-ctl">
          <button type="button" className="ft-go" onClick={toggleTimer}>
            {state.running ? <Pause /> : <Play />}
            {state.running ? "Pause" : finished ? "Restart" : untouched ? "Start" : "Resume"}
          </button>
          <div className="ft-btns">
            <button type="button" className="ft-sb" aria-label="Reset" data-tip="Reset" onClick={resetTimer}>
              <Reset />
            </button>
            <button type="button" className="ft-sb" aria-label="Skip to the next phase" data-tip="Skip to the next phase" disabled={config.mode !== "pom"} onClick={skipPhase}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 6.5v11l8-5.5-8-5.5z" />
                <path d="M18 6v12" />
              </svg>
            </button>
          </div>
        </div>
      </div>
      {config.mode === "pom" && (
        <div className="ft-dots" aria-hidden="true">
          {[1, 2, 3, 4].map((i) => (
            <i key={i} className={i <= state.done ? "ft-done" : i === state.cycle && state.phase === "focus" ? "ft-cur" : ""} />
          ))}
        </div>
      )}
      {LENGTHS.filter((length) => length.modes.includes(config.mode)).map(({ key, label: text }) => {
        const [min, max, step] = LENGTH_LIMITS[key];
        return (
          <div className="ft-len" key={key}>
            <span>{text}</span>
            <button type="button" className="ft-sb" aria-label={`Shorter ${text.toLowerCase()}`} disabled={config[key] <= min} onClick={() => change({ [key]: Math.max(min, config[key] - step) })}>
              −
            </button>
            <b>{config[key]} min</b>
            <button type="button" className="ft-sb" aria-label={`Longer ${text.toLowerCase()}`} disabled={config[key] >= max} onClick={() => change({ [key]: Math.min(max, config[key] + step) })}>
              +
            </button>
          </div>
        );
      })}
      <div className="ft-chk">
        <Checkbox
          checked={config.chime}
          onChange={(chime) => {
            change({ chime });
            if (chime) readyChime();
          }}
        >
          Chime when time is up
        </Checkbox>
      </div>
      <div className="ft-sum" role="status" aria-live="polite">
        {state.note ? (
          <span>{state.note}</span>
        ) : (
          <>
            <span>
              this session <b>{worked} min</b>
            </span>
            <span>
              <b>{state.done}</b> pomodoro{state.done === 1 ? "" : "s"}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
