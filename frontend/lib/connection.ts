import { createListeners } from "./listeners";

/**
 * Whether the admin can reach the server. The browser's offline event turns it off; a failed
 * save may report it with `markConnectionDown`; a successful `/healthz` probe turns it back on.
 * Ported from anneal's connection state.
 */
import { API } from "./api";

let down = false;
const listeners = createListeners();

function set(value: boolean) {
  if (down === value) return;
  down = value;
  listeners.tell();
}

export const markConnectionDown = () => set(true);
export const markConnectionUp = () => set(false);
export const isConnectionDown = () => down;
export const subscribeConnection = listeners.subscribe;

/** A fetch that never got an answer, as opposed to an answer that was an error. */
export const isNetworkError = (error: unknown) =>
  error instanceof TypeError && /failed to fetch|networkerror|load failed/i.test(error.message);

/**
 * Asks the server once; true when it answered. A `HEAD`, so there is no body: one that nobody reads keeps the request open for as long as
 * the page is.
 */
export async function probeServer(): Promise<boolean> {
  try {
    return (await fetch(`${API}/healthz`, { method: "HEAD", cache: "no-store" })).ok;
  } catch {
    return false;
  }
}
