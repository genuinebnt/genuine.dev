"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { fetchUsage, readView, viewHref, type StartedBy, type UsageRange, type UsageReport, type UsageView } from "../../../../lib/admin/aiUsage";

/** "Now" on the key's meters is a minute at most. */
const REFRESH_MS = 30_000;

/**
 * What the page shows, kept in its address: a link in an insight, a reload and Back all land on the same view. Opening the log
 * is a step Back undoes; narrowing it is not.
 */
export function useUsageView(): { view: UsageView; show: (change: Partial<UsageView>) => void } {
  const params = useSearchParams();
  const view = useMemo(() => readView(new URLSearchParams(params)), [params]);
  const show = useCallback(
    (change: Partial<UsageView>) => {
      const href = viewHref({ ...view, ...change });
      if (change.view && change.view !== view.view) {
        window.history.pushState(null, "", href);
        window.scrollTo({ top: 0, behavior: "instant" });
      } else window.history.replaceState(null, "", href);
    },
    [view],
  );
  return { view, show };
}

/** The figures, asked for again while the page is open and looked at. */
export function useUsageReport(range: UsageRange, who: StartedBy | null) {
  const [data, setData] = useState<UsageReport | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloads, setReloads] = useState(0);
  const waiting = useRef<(() => void)[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const load = () =>
      fetchUsage(range, who, controller.signal)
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
  }, [range, who, reloads]);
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
