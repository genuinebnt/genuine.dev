"use client";

import { useSyncExternalStore } from "react";
import { API } from "../apiBase";
import { readServerTiming } from "./timing";

/** One small question to the API just now: how much of the wait was the way there and back, and how much the server's work. */
export interface Reading {
  network: number;
  /** The server's own work, without the database. */
  server: number;
  database: number;
}

const ASK_EVERY_MS = 30_000;
/** Readings this browser remembers to know what is usual here, from this place. A day of an open admin, more or less. */
const REMEMBERED = 200;
const MEMORY_KEY = "speed-readings";

export interface RightNow {
  now: Reading | null;
  /** The middle of what this browser saw before. */
  usual: Reading | null;
}

let state: RightNow = { now: null, usual: null };
const listeners = new Set<() => void>();
let timer = 0;

type Remembered = [network: number, server: number, database: number];

function remembered(): Remembered[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(MEMORY_KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter((row): row is Remembered => Array.isArray(row) && row.length === 3 && row.every(Number.isFinite)) : [];
  } catch {
    return [];
  }
}

const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

/** Asks the smallest thing that reads the database. `null` when nothing answered. */
export async function readNow(): Promise<Reading | null> {
  const url = `${API}/api/status`;
  const started = performance.now();
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return null;
    const waited = performance.now() - started;
    const took = readServerTiming(response.headers.get("server-timing"));
    if (!took) return null;
    // The first one also opens the connection, which the browser tells apart from the wait.
    const entry = performance.getEntriesByName(url, "resource").at(-1) as PerformanceResourceTiming | undefined;
    const answered = entry && entry.startTime >= started - 1 && entry.requestStart > 0 ? entry.responseStart - entry.requestStart : waited;
    return { network: Math.max(0, answered - took.server), server: took.server - took.database, database: took.database };
  } catch {
    return null;
  }
}

async function ask() {
  if (document.visibilityState === "hidden") return;
  const now = await readNow();
  const before = remembered();
  const usual = before.length > 0 ? { network: middle(before.map(([network]) => network)), server: middle(before.map(([, server]) => server)), database: middle(before.map(([, , database]) => database)) } : null;
  state = { now, usual };
  for (const listener of listeners) listener();
  if (!now) return;
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify([...before, [now.network, now.server, now.database].map((ms) => Math.round(ms * 10) / 10)].slice(-REMEMBERED)));
  } catch {
    // Without storage every reading is only judged by itself.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    void ask();
    timer = window.setInterval(ask, ASK_EVERY_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.clearInterval(timer);
  };
}

const nobody = () => () => {};
const NOTHING: RightNow = { now: null, usual: null };

/** The newest reading, asked again while something on the page shows it. */
export const useRightNow = (enabled = true): RightNow =>
  useSyncExternalStore(
    enabled ? subscribe : nobody,
    () => (enabled ? state : NOTHING),
    () => NOTHING,
  );

/** Slower than this at the server is slow wherever one sits. */
const SLOW_SERVER_MS = 150;
/** Where nothing is remembered yet: farther than the other side of the world. */
const SLOW_NETWORK_MS = 400;

/** Which half is slow just now, against what is usual from here. */
export function slowHalf({ now, usual }: RightNow): "server" | "network" | null {
  if (!now) return null;
  if (now.server + now.database > SLOW_SERVER_MS) return "server";
  const limit = usual ? Math.max(usual.network * 2, usual.network + 100) : SLOW_NETWORK_MS;
  return now.network > limit ? "network" : null;
}
