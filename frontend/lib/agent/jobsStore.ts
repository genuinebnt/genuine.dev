import { useSyncExternalStore } from "react";
import { getJobs, noJobs, pollDelayMs, type Jobs } from "./jobs";

/**
 * The jobs tray's list, shared by the header's two buttons, the tray and the panel (the header sits above the admin layout, so
 * this is a store rather than React context). It asks the server only while something is listening, backs off when nothing runs,
 * and asks at once when the owner returns to the tab or a run starts or ends (`REFRESH_JOBS`).
 */
export const REFRESH_JOBS = "agent-jobs-refresh";

type Snapshot = { jobs: Jobs; failed: boolean; loaded: boolean };
const empty: Snapshot = { jobs: noJobs, failed: false, loaded: false };

let snapshot: Snapshot = empty;
let trayOpen = false;
let timer: number | null = null;
let controller: AbortController | null = null;
const listeners = new Set<() => void>();
const trayListeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function schedule() {
  if (timer !== null) window.clearTimeout(timer);
  timer = window.setTimeout(() => void load(), pollDelayMs(snapshot.jobs, trayOpen));
}

async function load() {
  controller?.abort();
  const mine = new AbortController();
  controller = mine;
  try {
    snapshot = { jobs: await getJobs(mine.signal), failed: false, loaded: true };
  } catch {
    // A newer ask took this one's place and brings the list.
    if (mine.signal.aborted) return;
    // The last list stays, marked as stale, so a tray can say so instead of looking empty.
    snapshot = { ...snapshot, failed: true };
  }
  emit();
  if (listeners.size > 0) schedule();
}

function onVisible() {
  if (document.visibilityState === "visible") void load();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    void load();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(REFRESH_JOBS, onRefresh);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(REFRESH_JOBS, onRefresh);
    }
  };
}

function onRefresh() {
  void load();
}

/** The latest list. `failed` is true when the last ask could not be answered. */
export function useJobs(): Snapshot {
  return useSyncExternalStore(subscribe, () => snapshot, () => empty);
}

/** Whether the assistant has a run going, as of the latest list. Not a hook: a keystroke handler may ask it. */
export function anythingRunning(): boolean {
  return snapshot.jobs.running.length > 0;
}

/** Opens or closes the tray; while it is open the list is asked for every few seconds. */
export function setTrayOpen(value: boolean) {
  if (trayOpen === value) return;
  trayOpen = value;
  trayListeners.forEach((listener) => listener());
  if (value) void load();
}

/** Whether the jobs tray is open. The header button and the panel's Jobs chip share it. */
export function useTrayOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      trayListeners.add(listener);
      return () => void trayListeners.delete(listener);
    },
    () => trayOpen,
    () => false,
  );
}

/** Asks again now: a run started, ended or was answered. */
export function refreshJobs() {
  window.dispatchEvent(new Event(REFRESH_JOBS));
}
