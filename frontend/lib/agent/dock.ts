import { useSyncExternalStore } from "react";
import { PHONE_QUERY } from "../phone";

/** The docked panel's width on a desktop, from the board ("Assistant without a floating window", docs/redesign/Refresh16). */
export const DOCK_WIDTH_PX = 380;

const STORAGE_KEY = "genuine:assistant.dock";

/** The Assistant page is the chat itself and the sign-in page has no assistant, so neither offers the panel. */
export function dockAvailable(pathname: string): boolean {
  return pathname !== "/admin/login" && pathname !== "/admin/assistant" && !pathname.startsWith("/admin/assistant/");
}

/**
 * Whether the assistant is open beside the page (a desktop) or over it as a sheet (a phone). One owner for the answer, so the
 * header's ✦ button, the panel and the page that makes room for it always agree. A desktop remembers the choice across pages and
 * visits; a phone starts with the sheet closed every time, because a sheet left open would cover the page it was opened from.
 */
let open = false;
let request: DockRequest | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function onPhone(): boolean {
  return typeof window !== "undefined" && window.matchMedia(PHONE_QUERY).matches;
}

function remember(value: boolean) {
  try {
    if (value) localStorage.setItem(STORAGE_KEY, "open");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private mode: the panel simply is not remembered.
  }
}

export function setDockOpen(value: boolean) {
  if (open === value) return;
  open = value;
  if (!onPhone()) remember(value);
  emit();
}

export const toggleDock = () => setDockOpen(!open);

/** What the owner asked the panel to show when it opened: a conversation, a prompt to send, or a sentence to finish in the box. */
export type DockRequest = { thread?: string; prompt?: string; draft?: string };

/**
 * Opens the panel, and says what to show. The header, the jobs tray and the command palette sit outside the panel's React tree,
 * so they ask through here and the panel picks the request up.
 */
export function openAssistant(next: DockRequest = {}) {
  request = next.thread || next.prompt || next.draft ? next : null;
  if (!open) setDockOpen(true);
  else emit();
}

/** The panel has taken the request; it is not shown twice. */
export function takeDockRequest(): DockRequest | null {
  const taken = request;
  request = null;
  return taken;
}

/** Called once by the panel when it mounts: restores what a desktop left, never a phone's sheet. */
export function restoreDock() {
  if (onPhone()) return;
  try {
    if (localStorage.getItem(STORAGE_KEY) === "open") {
      open = true;
      emit();
    }
  } catch {
    // Nothing remembered.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The request waiting for the panel, if any. */
export function useDockRequest(): DockRequest | null {
  return useSyncExternalStore(subscribe, () => request, () => null);
}

/** Re-renders when the panel opens or closes. */
export function useDockOpen(): boolean {
  return useSyncExternalStore(subscribe, () => open, () => false);
}
