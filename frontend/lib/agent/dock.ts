import { useSyncExternalStore } from "react";
import { createPlacements } from "../floating/placements";
import { PHONE_QUERY } from "../phone";

const STORAGE_KEY = "genuine:assistant.dock";
const MODE_KEY = "genuine:assistant.dock.mode";

/** Where the floating assistant was left, for each kind of page. */
export const dockPlacements = createPlacements("genuine:assistant.float");

/** The Assistant page is the chat itself and the sign-in page has no assistant, so neither offers the panel. */
export function dockAvailable(pathname: string): boolean {
  return pathname !== "/admin/login" && !isAssistantScreen(pathname);
}

/** The Assistant page and its sub-pages (memory, inbox): the chat fills the window there. */
export function isAssistantScreen(pathname: string): boolean {
  return pathname === "/admin/assistant" || pathname.startsWith("/admin/assistant/");
}

/**
 * Whether the assistant is open beside the page (a desktop) or over it as a sheet (a phone). One owner for the answer, so the
 * header's ✦ button, the panel and the page that makes room for it always agree. A desktop remembers the choice across pages and
 * visits; a phone starts with the sheet closed every time, because a sheet left open would cover the page it was opened from.
 */
let open = false;
let mode: DockMode = "float";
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

/** Floating over the page where the owner left it (the default), or attached to the right edge with the page making room. */
export type DockMode = "docked" | "float";

export function setDockMode(next: DockMode) {
  if (mode === next) return;
  mode = next;
  try {
    if (next === "docked") localStorage.setItem(MODE_KEY, "docked");
    else localStorage.removeItem(MODE_KEY);
  } catch {
    // Private mode: the mode is not remembered.
  }
  emit();
}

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

/**
 * [`openAssistant`] from something on every admin page, the bell. On the Assistant's own screens there is no panel: the request
 * waits for the chat, which only the first of them shows, so `goTo` is asked for that page from the others.
 */
export function handToAssistant(next: DockRequest, pathname: string, goTo: (href: string) => void) {
  if (dockAvailable(pathname)) return openAssistant(next);
  request = next;
  emit();
  if (pathname !== "/admin/assistant") goTo("/admin/assistant");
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
    if (localStorage.getItem(MODE_KEY) === "docked") mode = "docked";
    dockPlacements.restore();
    if (localStorage.getItem(STORAGE_KEY) === "open") open = true;
    emit();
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

/** Re-renders when the panel changes between floating and docked. */
export function useDockMode(): DockMode {
  return useSyncExternalStore(subscribe, () => mode, () => "float");
}
