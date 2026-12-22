import { useSyncExternalStore } from "react";

/** How the owner watches the assistant, kept in this browser. */
export type PresenceSettings = {
  /** The pointer that glides between targets; on a desktop only. */
  pointer: boolean;
  /** No pauses between actions and no pointer. */
  fast: boolean;
};

export const PRESENCE_KEY = "agent-presence";
const DEFAULTS: PresenceSettings = { pointer: true, fast: false };

export function parseSettings(stored: string | null): PresenceSettings {
  try {
    const value = JSON.parse(stored ?? "{}") as Partial<PresenceSettings>;
    return {
      pointer: typeof value.pointer === "boolean" ? value.pointer : DEFAULTS.pointer,
      fast: typeof value.fast === "boolean" ? value.fast : DEFAULTS.fast,
    };
  } catch {
    return DEFAULTS;
  }
}

let current: PresenceSettings | null = null;
const listeners = new Set<() => void>();

export function presenceSettings(): PresenceSettings {
  if (typeof window === "undefined") return DEFAULTS;
  if (!current) {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(PRESENCE_KEY);
    } catch {
      // Storage blocked: the defaults stand for this visit.
    }
    current = parseSettings(stored);
  }
  return current;
}

export function setPresenceSettings(change: Partial<PresenceSettings>) {
  current = { ...presenceSettings(), ...change };
  try {
    window.localStorage.setItem(PRESENCE_KEY, JSON.stringify(current));
  } catch {
    // Storage blocked: it holds for this visit only.
  }
  listeners.forEach((listener) => listener());
}

export function usePresenceSettings(): PresenceSettings {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    presenceSettings,
    () => DEFAULTS,
  );
}
