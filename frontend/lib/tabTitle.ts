import { mmss, type TimerConfig, type TimerPhase, type TimerState } from "./focusTimer";

const PHASE_LABEL: Record<TimerPhase, string> = { focus: "Focus", break: "Break", long: "Long break" };

/** `18:42 · Focus` while the timer runs; null when it is stopped, so the page's own title shows. */
export function timerTitlePrefix(config: TimerConfig, state: TimerState): string | null {
  if (!state.running) return null;
  const label = config.mode === "pom" ? PHASE_LABEL[state.phase] : config.mode === "timer" ? "Timer" : "Stopwatch";
  return `${mmss(state.secs)} · ${label}`;
}

/**
 * Puts a prefix in front of whatever title the page sets. The page stays the source of the
 * title (a route change writes a new one), so the keeper re-reads it and prefixes again
 * rather than restoring a stale copy.
 */
export function createTitleKeeper(read: () => string, write: (title: string) => void) {
  let base = read();
  let written = base;
  let prefix: string | null = null;

  const publish = () => {
    written = prefix ? `${prefix} — ${base}` : base;
    if (read() !== written) write(written);
  };

  return {
    /** Call when the document title may have changed; adopts a title the page set and re-applies the prefix. */
    pageTitleMayHaveChanged() {
      if (read() === written) return;
      base = read();
      publish();
    },
    setPrefix(next: string | null) {
      if (next === prefix) return;
      this.pageTitleMayHaveChanged();
      prefix = next;
      publish();
    },
  };
}
