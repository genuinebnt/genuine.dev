// The focus timer's state, ported from anneal (web/src/focusStore.ts). One timer is shared by every place that shows it (the header), so it keeps
// running while you move between pages. Only the chosen lengths are remembered, in this browser; nothing goes to the server.

import { useSyncExternalStore } from "react";

export type TimerMode = "pom" | "timer" | "sw";
export type TimerPhase = "focus" | "break" | "long";

export interface TimerConfig {
  mode: TimerMode;
  /** Minutes. */
  focus: number;
  breakLength: number;
  countdown: number;
  /** A short two-note chime when a phase or the countdown ends. Off unless chosen. */
  chime: boolean;
}

export interface TimerState {
  phase: TimerPhase;
  /** Seconds left (pomodoro, timer) or elapsed (stopwatch). */
  secs: number;
  total: number;
  running: boolean;
  /** Which of the four focus sessions this is, and how many are done. */
  cycle: number;
  done: number;
  /** What just happened, for the status line. */
  note: string;
}

export const DEFAULT_CONFIG: TimerConfig = { mode: "pom", focus: 25, breakLength: 5, countdown: 45, chime: false };

/** Minutes a length may be set to, per setting. */
export const LENGTH_LIMITS = { focus: [5, 60, 5], breakLength: [3, 20, 1], countdown: [5, 90, 5] } as const;

const STORAGE_KEY = "genuine:focus.cfg";

const lengthSeconds = (c: TimerConfig, mode: TimerMode, phase: TimerPhase) =>
  (mode === "timer" ? c.countdown : phase === "focus" ? c.focus : phase === "break" ? c.breakLength : c.breakLength * 3) * 60;

export function freshTimer(c: TimerConfig, mode: TimerMode = c.mode): TimerState {
  const total = mode === "sw" ? 0 : lengthSeconds(c, mode, "focus");
  return { phase: "focus", secs: total, total, running: false, cycle: 1, done: 0, note: "" };
}

/** The state `dt` seconds later. A finished phase moves to the next one (pomodoro) or stops (timer). */
export function advanceTimer(s: TimerState, dt: number, c: TimerConfig, mode: TimerMode): TimerState {
  if (!s.running) return s;
  if (mode === "sw") return { ...s, secs: s.secs + dt };
  const secs = s.secs - dt;
  if (secs > 0) return { ...s, secs };
  if (mode === "timer") return { ...s, secs: 0, running: false, note: "Time is up." };
  if (s.phase === "focus") {
    const done = s.done + 1;
    const phase: TimerPhase = done % 4 === 0 ? "long" : "break";
    const total = lengthSeconds(c, mode, phase);
    return { ...s, phase, done, secs: total, total, note: phase === "long" ? "Four sessions done. Take a long break." : "Focus session done. Break time." };
  }
  const cycle = s.phase === "long" ? 1 : Math.min(4, s.cycle + 1);
  const total = lengthSeconds(c, mode, "focus");
  return { ...s, phase: "focus", cycle, done: s.phase === "long" ? 0 : s.done, secs: total, total, note: "Break over. Back to it." };
}

export const mmss = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(Math.floor(n % 60)).padStart(2, "0")}`;

/** Parses the stored config, ignoring anything that is not a known field of the right type. */
export function parseConfig(raw: unknown): TimerConfig {
  const found = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const minutes = (key: keyof typeof LENGTH_LIMITS) => {
    const value = found[key];
    const [min, max] = LENGTH_LIMITS[key];
    return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : DEFAULT_CONFIG[key];
  };
  return {
    mode: found.mode === "timer" || found.mode === "sw" || found.mode === "pom" ? found.mode : DEFAULT_CONFIG.mode,
    focus: minutes("focus"),
    breakLength: minutes("breakLength"),
    countdown: minutes("countdown"),
    chime: found.chime === true,
  };
}

export interface TimerSnapshot {
  config: TimerConfig;
  state: TimerState;
  /** Focus seconds spent since the page was opened. */
  spent: number;
}

const SERVER_SNAPSHOT: TimerSnapshot = { config: DEFAULT_CONFIG, state: freshTimer(DEFAULT_CONFIG), spent: 0 };

let snapshot: TimerSnapshot | null = null;
const listeners = new Set<() => void>();
let audio: AudioContext | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;
let lastTick = 0;

function current(): TimerSnapshot {
  if (!snapshot) {
    let stored: unknown = null;
    try {
      stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    } catch {
      // Storage can be unavailable or hold something unreadable: start from the defaults.
    }
    const config = parseConfig(stored);
    snapshot = { config, state: freshTimer(config), spent: 0 };
  }
  return snapshot;
}

function update(next: TimerSnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

/** Two soft notes. The context is made on a click (browsers refuse sound before one), so a chime is only possible once the timer was used. */
function chime() {
  const context = audio;
  if (!context) return;
  void context.resume();
  const start = context.currentTime;
  [660, 880].forEach((frequency, index) => {
    const at = start + index * 0.25;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.2, at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.25);
  });
}

// Time comes from the clock, not from counting ticks, so a throttled background tab catches up instead of drifting.
function syncTicker() {
  const running = current().state.running;
  if (running && !ticker) {
    lastTick = Date.now();
    ticker = setInterval(() => {
      const now = Date.now();
      const dt = (now - lastTick) / 1000;
      lastTick = now;
      const { config, state, spent } = current();
      const next = advanceTimer(state, dt, config, config.mode);
      const focusing = config.mode !== "pom" || state.phase === "focus";
      if (next.note && next.note !== state.note && config.chime) chime();
      update({ config, state: next, spent: spent + (focusing ? dt : 0) });
      syncTicker();
    }, 500);
  } else if (!running && ticker) {
    clearInterval(ticker);
    ticker = null;
  }
}

/** Replaces the timer state (a function gets the current one). */
export function setTimerState(next: TimerState | ((s: TimerState) => TimerState)) {
  const now = current();
  update({ ...now, state: typeof next === "function" ? next(now.state) : next });
  syncTicker();
}

/** Changes the mode or lengths, remembers them in this browser, and starts the timer over when it is stopped. */
export function setTimerConfig(config: TimerConfig) {
  const now = current();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // The choice is simply not remembered here.
  }
  const reset = config.mode !== now.config.mode || (!now.state.running && now.state.secs === now.state.total);
  update({ ...now, config, state: reset ? freshTimer(config) : now.state });
  syncTicker();
}

/** Called from a click, so the chime's audio context can be made ready here. */
export function readyChime() {
  if (!audio && typeof AudioContext !== "undefined") audio = new AudioContext();
}

/** Start or pause; a finished countdown starts again. */
export function toggleTimer() {
  const { config, state } = current();
  if (config.chime) readyChime();
  const finished = config.mode === "timer" && !state.running && state.secs === 0;
  setTimerState(finished ? { ...freshTimer(config), running: true } : { ...state, running: !state.running, note: "" });
}

export function resetTimer() {
  setTimerState(freshTimer(current().config));
}

/** Ends the current phase now (pomodoro only). */
export function skipPhase() {
  const { config } = current();
  if (config.mode !== "pom") return;
  setTimerState((x) => ({ ...advanceTimer({ ...x, running: true }, x.secs + 1, config, config.mode), running: x.running }));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useFocusTimer(): TimerSnapshot {
  return useSyncExternalStore(subscribe, current, () => SERVER_SNAPSHOT);
}
