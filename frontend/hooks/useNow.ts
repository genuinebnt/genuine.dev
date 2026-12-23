"use client";

import { useSyncExternalStore } from "react";
import { createListeners } from "../lib/listeners";

let timer: number | undefined;
let latest = Date.now();

// One clock for every live timer on the page, never one interval per element.
const listeners = createListeners({
  start() {
    latest = Date.now();
    timer = window.setInterval(() => {
      latest = Date.now();
      listeners.tell();
    }, 250);
  },
  stop: () => window.clearInterval(timer),
});

const idle = () => 0;
const nothing = () => () => undefined;

/** The time in ms, refreshed four times a second while `live`; a constant 0 (and no timer) when not. */
export function useNow(live: boolean): number {
  return useSyncExternalStore(live ? listeners.subscribe : nothing, live ? () => latest : idle, idle);
}
