type Listener<Args extends unknown[]> = (...args: Args) => void;

/**
 * Who to tell when a value kept outside React changes: `subscribe` is what `useSyncExternalStore` takes, `tell` calls everyone.
 * `start` runs when the first listener arrives and `stop` when the last one leaves, for a store that polls only while it is watched.
 */
export function createListeners<Args extends unknown[] = []>({ start, stop }: { start?: () => void; stop?: () => void } = {}) {
  const listeners = new Set<Listener<Args>>();
  return {
    subscribe(listener: Listener<Args>): () => void {
      listeners.add(listener);
      if (listeners.size === 1) start?.();
      return () => {
        if (listeners.delete(listener) && listeners.size === 0) stop?.();
      };
    },
    /** A listener that leaves while the others are told does not upset the round. */
    tell(...args: Args): void {
      [...listeners].forEach((listener) => listener(...args));
    },
    get watched(): boolean {
      return listeners.size > 0;
    },
  };
}
