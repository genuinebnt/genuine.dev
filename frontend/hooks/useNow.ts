"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let timer: number | undefined;
let latest = Date.now();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (timer === undefined) {
    // One clock for every live timer on the page, never one interval per element.
    latest = Date.now();
    timer = window.setInterval(() => {
      latest = Date.now();
      listeners.forEach((notify) => notify());
    }, 250);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== undefined) {
      window.clearInterval(timer);
      timer = undefined;
    }
  };
}

const idle = () => 0;
const nothing = () => () => undefined;

/** The time in ms, refreshed four times a second while `live`; a constant 0 (and no timer) when not. */
export function useNow(live: boolean): number {
  return useSyncExternalStore(live ? subscribe : nothing, live ? () => latest : idle, idle);
}
