"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { failureWords } from "../../../lib/failureWords";

const REFRESH_MS = 30_000;

/**
 * What a page of figures shows, kept in its address: a link in an insight, a reload and Back all land on the same view. Opening the
 * log is a step Back undoes; narrowing it is not. `read` and `href` must be the same functions at every render.
 */
export function useAddressView<View extends { view: string }>(read: (params: URLSearchParams) => View, href: (view: View) => string): { view: View; show: (change: Partial<View>) => void } {
  const params = useSearchParams();
  const view = useMemo(() => read(new URLSearchParams(params)), [params, read]);
  const show = useCallback(
    (change: Partial<View>) => {
      const next = href({ ...view, ...change });
      if (change.view && change.view !== view.view) {
        window.history.pushState(null, "", next);
        window.scrollTo({ top: 0, behavior: "instant" });
      } else window.history.replaceState(null, "", next);
    },
    [view, href],
  );
  return { view, show };
}

/** The figures, asked for again while the page is open and looked at. `ask` changes with what it asks for, and only then. */
export function useFigures<Report>(ask: (signal: AbortSignal) => Promise<Report>) {
  const [data, setData] = useState<Report | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloads, setReloads] = useState(0);
  const waiting = useRef<(() => void)[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const load = () =>
      ask(controller.signal)
        .then((next) => {
          setData(next);
          setFailed(false);
        })
        .catch(() => !controller.signal.aborted && setFailed(true))
        .finally(() => waiting.current.splice(0).forEach((done) => done()));
    void load();
    const again = () => document.visibilityState === "visible" && void load();
    const timer = window.setInterval(again, REFRESH_MS);
    document.addEventListener("visibilitychange", again);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
    };
  }, [ask, reloads]);
  const reload = useCallback(
    () =>
      new Promise<void>((done) => {
        waiting.current.push(done);
        setReloads((count) => count + 1);
      }),
    [],
  );
  return { data, failed, reload };
}

interface LogPage<Line> {
  lines: Line[];
  more: boolean;
}

/**
 * The lines a log's filters leave, and older ones as they are asked for. The old lines stay on screen while new ones load. `ask`
 * changes with the filters, and only then.
 */
export function useLogLines<Line>(ask: (after: Line | undefined, signal?: AbortSignal) => Promise<LogPage<Line>>, reloads: number) {
  const [log, setLog] = useState<LogPage<Line> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const asked = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const turn = ++asked.current;
    ask(undefined, controller.signal).then(
      (next) => {
        if (turn !== asked.current) return;
        setLog(next);
        setError(null);
      },
      (problem: unknown) => {
        if (controller.signal.aborted) return;
        setLog((shown) => shown ?? { lines: [], more: false });
        setError(failureWords(problem, "The log could not be loaded."));
      },
    );
    return () => controller.abort();
  }, [ask, reloads]);

  async function older() {
    const last = log?.lines.at(-1);
    if (!log || !last) return;
    const turn = asked.current;
    setLoadingOlder(true);
    try {
      const next = await ask(last);
      if (turn === asked.current) setLog({ lines: [...log.lines, ...next.lines], more: next.more });
    } catch (problem) {
      setError(failureWords(problem, "The older lines could not be loaded."));
    } finally {
      setLoadingOlder(false);
    }
  }
  return { log, error, older, loadingOlder };
}

export type LogLines<Line> = ReturnType<typeof useLogLines<Line>>;
