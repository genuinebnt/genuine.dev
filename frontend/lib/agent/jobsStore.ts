import { useSyncExternalStore } from "react";
import { wasAnswered } from "./client";
import { sendAnswer, type Waiting } from "./inbox";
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

type Asked = Pick<Waiting, "run" | "call" | "proposal">;
const nameOf = ({ run, call }: Pick<Asked, "run" | "call">) => `${run} ${call}`;
/** What the owner answered here. The server's list may be older than the answer, so it is never asked again from the list. */
const answered = new Set<string>();

function show(next: Snapshot) {
  snapshot = { ...next, jobs: { ...next.jobs, needs_you: next.jobs.needs_you.filter((job) => !answered.has(nameOf(job))) } };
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
    show({ jobs: await getJobs(mine.signal), failed: false, loaded: true });
  } catch {
    // A newer ask took this one's place and brings the list.
    if (mine.signal.aborted) return;
    // The last list stays, marked as stale, so a tray can say so instead of looking empty.
    show({ ...snapshot, failed: true });
  }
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

type Answered = Asked & { approve: boolean };
const answerListeners = new Set<(answer: Answered) => void>();

/** Told of every answer that reached the server, whichever place on the page gave it. Returns what stops it. */
export function onAnswered(listener: (answer: Answered) => void): () => void {
  answerListeners.add(listener);
  return () => void answerListeners.delete(listener);
}

/** Whether the owner answered this call in this browser. */
export const answeredHere = (run: string, call: string) => answered.has(nameOf({ run, call }));

/**
 * The owner's answer to a change that waits, from whichever place shows it. It leaves every list at once, and comes back only
 * when the answer did not arrive. `words` are the owner's, when they reworded the change. Rejects with the server's reason when the change was not made.
 */
export async function answerWaiting(item: Asked, approve: boolean, words?: string): Promise<void> {
  answered.add(nameOf(item));
  show(snapshot);
  try {
    await sendAnswer(item, approve, words);
    answerListeners.forEach((listener) => listener({ run: item.run, call: item.call, proposal: item.proposal, approve }));
  } catch (error) {
    if (!wasAnswered(error)) answered.delete(nameOf(item));
    throw error;
  } finally {
    refreshJobs();
  }
}
