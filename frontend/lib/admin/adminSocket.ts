import { API } from "../api";
import { getToken } from "../auth/session";
import type { AdminNotification } from "./types";

/** What the server pushes to a signed-in browser. */
export type AdminEvent =
  | { type: "new"; item: AdminNotification; unread: number }
  | { type: "refresh"; unread: number }
  /** The assistant changed something, or a change of its was taken back. */
  | { type: "changed"; tool: string; kind: string; id: string }
  /** Events may have been missed (the connection was down): read what is shown again. */
  | { type: "resync" };

export type AdminListener = { onEvent: (event: AdminEvent) => void; onConnectionChange?: (connected: boolean) => void };

const KINDS = new Set<AdminEvent["type"]>(["new", "refresh", "changed", "resync"]);
const MIN_RECONNECT_MS = 1_000;
const MAX_RECONNECT_MS = 30_000;

const listeners = new Set<AdminListener>();
let ws: WebSocket | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let delay = MIN_RECONNECT_MS;
/** A connection was open and was lost, so what happened meanwhile is unknown. */
let dropped = false;

function tell(event: AdminEvent) {
  [...listeners].forEach((listener) => listener.onEvent(event));
}

function connection(up: boolean) {
  [...listeners].forEach((listener) => listener.onConnectionChange?.(up));
}

function close() {
  if (timer !== null) clearTimeout(timer);
  timer = null;
  const open = ws;
  ws = null;
  dropped = false;
  delay = MIN_RECONNECT_MS;
  open?.close();
}

function connect() {
  const token = getToken();
  if (!token || ws || listeners.size === 0) return;
  const socket = new WebSocket(`${API.replace(/^http/, "ws")}/api/admin/notifications/ws?token=${encodeURIComponent(token)}`);
  ws = socket;
  socket.onopen = () => {
    delay = MIN_RECONNECT_MS;
    connection(true);
    if (dropped) tell({ type: "resync" });
    dropped = false;
  };
  socket.onmessage = (message) => {
    try {
      const event = JSON.parse(String(message.data)) as AdminEvent;
      if (KINDS.has(event.type)) tell(event);
    } catch {
      // A frame that is not JSON is not an event.
    }
  };
  socket.onclose = () => {
    // A socket this module closed itself has already been let go of.
    if (ws !== socket) return;
    ws = null;
    dropped = true;
    connection(false);
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(connect, delay);
    delay = Math.min(delay * 2, MAX_RECONNECT_MS);
  };
  socket.onerror = () => socket.close();
}

function onAuthChange() {
  if (getToken()) connect();
  else close();
}

/**
 * Listens to the one admin WebSocket, which is open while anything listens in a signed-in browser and reconnects with backoff.
 * Returns what stops listening.
 */
export function connectAdminEvents(listener: AdminListener): () => void {
  if (listeners.size === 0) window.addEventListener("auth-change", onAuthChange);
  listeners.add(listener);
  listener.onConnectionChange?.(ws?.readyState === WebSocket.OPEN);
  connect();
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener("auth-change", onAuthChange);
    close();
  };
}
