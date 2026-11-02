/**
 * Whether the admin can reach the server. The browser's offline event turns it off; a failed
 * save may report it with `markConnectionDown`; a successful `/healthz` probe turns it back on.
 * Ported from anneal's connection state.
 */
let down = false;
const listeners = new Set<() => void>();

function set(value: boolean) {
  if (down === value) return;
  down = value;
  listeners.forEach((listener) => listener());
}

export const markConnectionDown = () => set(true);
export const markConnectionUp = () => set(false);
export const isConnectionDown = () => down;
export function subscribeConnection(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A fetch that never got an answer, as opposed to an answer that was an error. */
export const isNetworkError = (error: unknown) =>
  error instanceof TypeError && /failed to fetch|networkerror|load failed/i.test(error.message);

/** Asks the server once; true when it answered. */
export async function probeServer(): Promise<boolean> {
  try {
    return (await fetch("/healthz", { cache: "no-store" })).ok;
  } catch {
    return false;
  }
}
